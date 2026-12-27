/**
 * Long-form renderer: one muted clip per scene, then a stream copy join plus one audio pass.
 * A finished scene is skipped as long as its script, timing and frame range are unchanged, so an interrupted render resumes and
 * a fix costs one scene. Code edits are not detected: force those scenes with --only.
 *
 *   node scripts/render_chunks.mjs out/film-16x9.mp4 [--comp StoryTold-Landscape] [--only id,id] [--skip id,id] [--concurrency 3] [--scale 1]
 *     --picture  render scenes only (--skip needs this)      --join  join only (audio pass + mux)
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'package.json'));
const { bundle } = require('@remotion/bundler');
const { renderMedia, selectComposition, openBrowser } = require('@remotion/renderer');

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const has = (k) => argv.includes(`--${k}`);
const out = path.resolve(root, argv[0] && !argv[0].startsWith('--') ? argv[0] : 'out/episode-16x9.mp4');
const comp = opt('comp', 'StoryTold-Landscape'), concurrency = Number(opt('concurrency', 3)), scale = Number(opt('scale', 1));
const only = opt('only', '').split(',').filter(Boolean), skip = opt('skip', '').split(',').filter(Boolean);

const episode = JSON.parse(readFileSync(path.join(root, 'src/data/active-episode.json'), 'utf8'));
const fps = episode.fps || 30;
const total = Math.ceil(episode.totalDurationSec * fps);
const dir = path.join(root, 'out/chunks', `${episode.id}-${comp}${scale === 1 ? '' : `-x${scale}`}`);
mkdirSync(dir, { recursive: true });

const bin = (name) => {
  const pkg = `@remotion/compositor-${process.platform}-${process.arch}${process.platform === 'linux' ? '-gnu' : ''}`;
  const d = path.join(root, 'node_modules', pkg);
  return { file: path.join(d, name), env: { ...process.env, LD_LIBRARY_PATH: d, DYLD_LIBRARY_PATH: d } };
};
const run = (name, args) => {
  const b = bin(name);
  return execFileSync(b.file, args, { env: b.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
};
const frames = (f) => Number(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f]).trim().replace(/,$/, ''));

// Frame ranges follow the scene starts, exactly as StoryToldVideo lays them out
const starts = episode.scenes.map((s) => Math.round(s.startSec * fps));
starts[0] = 0;
const chunks = episode.scenes.map((s, i) => {
  const from = starts[i], to = (starts[i + 1] ?? total) - 1;
  const words = (episode.words ?? []).filter((w) => w.startSec >= s.startSec - 1 && w.startSec < s.endSec + 1).map((w) => [w.word, +(w.startSec - s.startSec).toFixed(3), +(w.endSec - s.startSec).toFixed(3)]);
  const { startSec, endSec, sfx, ambience, ...look } = s;
  const key = createHash('sha1').update(JSON.stringify([look, words.map((w) => w[0]), to - from, episode.scenes[i - 1]?.type, episode.scenes[i + 1]?.type, comp, scale])).digest('hex');
  const times = words.flatMap((w) => w.slice(1));
  return { times, id: s.id, from, to, n: to - from + 1, key, file: path.join(dir, `${s.id}.mp4`) };
});
// Word times are rounded to a millisecond in the episode file, so allow for that much drift
const sameKey = (c) => {
  const k = JSON.parse(readFileSync(`${c.file}.key`, 'utf8'));
  return k.key === c.key && k.times.length === c.times.length && k.times.every((t, i) => Math.abs(t - c.times[i]) < 0.005);
};
const ready = (c) => existsSync(c.file) && existsSync(`${c.file}.key`) && sameKey(c) && frames(c.file) === c.n;

const browserExecutable = process.env.REMOTION_BROWSER || null;
const chromiumOptions = { gl: process.env.REMOTION_GL || (process.platform === 'darwin' ? 'angle' : 'swangle') };
const base = { browserExecutable, chromiumOptions, timeoutInMilliseconds: 240000, logLevel: 'error' };
let serveUrl, browser;
const open = async (inputProps) => {
  serveUrl ??= await bundle({ entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public'), outDir: path.join(tmpdir(), `storytold-bundle-${process.pid}`) });
  browser ??= await openBrowser('chrome', { browserExecutable, chromiumOptions });
  return selectComposition({ serveUrl, id: comp, inputProps, puppeteerInstance: browser, ...base });
};

if (!has('join')) {
  const todo = chunks.filter((c) => (only.length ? only.includes(c.id) : !skip.includes(c.id) && !ready(c)));
  console.log(`${todo.length} of ${chunks.length} scenes to render, ${todo.reduce((n, c) => n + c.n, 0)} frames`);
  for (const [i, c] of todo.entries()) {
    const t0 = Date.now(), part = `${c.file}.part.mp4`;
    const composition = await open({});
    await renderMedia({
      ...base, composition, serveUrl, codec: 'h264', crf: 17, x264Preset: 'medium', pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 95, muted: true, scale, concurrency,
      frameRange: [c.from, c.to], outputLocation: part, puppeteerInstance: browser, overwrite: true,
    });
    if (frames(part) !== c.n) throw new Error(`${c.id}: expected ${c.n} frames, got ${frames(part)}`);
    renameSync(part, c.file);
    writeFileSync(`${c.file}.key`, JSON.stringify({ key: c.key, times: c.times }));
    console.log(`[${i + 1}/${todo.length}] ${c.id}: ${c.n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s (${((Date.now() - t0) / c.n).toFixed(0)} ms/frame)`);
  }
}
if (!has('picture')) {
  const missing = chunks.filter((c) => !ready(c));
  if (missing.length) throw new Error(`Not rendered or out of date: ${missing.map((c) => c.id).join(', ')}`);
  const audio = path.join(dir, 'audio.wav'), list = path.join(dir, 'list.txt');
  const composition = await open({ audioOnly: true });
  await renderMedia({ ...base, composition, serveUrl, codec: 'wav', inputProps: { audioOnly: true }, outputLocation: audio, concurrency: 4, puppeteerInstance: browser, overwrite: true });
  writeFileSync(list, chunks.map((c) => `file '${c.file}'`).join('\n'));
  mkdirSync(path.dirname(out), { recursive: true });
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', out]);
  if (frames(out) !== total) throw new Error(`Joined film has ${frames(out)} frames, expected ${total}`);
  console.log(`Joined ${chunks.length} scenes, ${total} frames -> ${path.relative(root, out)}`);
}
await browser?.close({ silent: true });
if (serveUrl) rmSync(serveUrl, { recursive: true, force: true });
