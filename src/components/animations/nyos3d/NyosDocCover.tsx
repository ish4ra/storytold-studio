import React, { useEffect, useMemo, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { NyosModel } from './NyosModel';
import { NyosStage, useStage } from './NyosStage';
import type { Look } from './NyosStage';
import { PLAIN_VERT, WORLD } from './shaders';
import { WATER_Y } from './terrain';

/** Fraunces for the words; Corben for the number, because the curled 4 in Fraunces misreads at phone size */
const FACES = { Fraunces: 'fraunces/fraunces-latin-900-normal.woff2', Corben: 'corben/corben-latin-700-normal.woff2' };
/** Loads the bundled OFL faces and holds the still until they are ready, so it can never fall back to a system font */
function useFaces(): boolean {
  const [handle] = useState(() => delayRender('Loading cover fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(Object.entries(FACES).map(([name, file]) => new FontFace(name, `url(${staticFile(`fonts/${file}`)}) format('woff2')`).load())).then((all) => {
      all.forEach((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f));
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
}

/** Low, warm sun: long soft shadows on pale card */
const NOON: Look = {
  sunDir: [0.74, 0.44, 0.46], sun: lin('#FFE6C2', 2.75), sky: lin('#D6CDD0', 0.62), ground: lin('#A98C74', 0.4),
  hazeCol: lin('#F3E8D6', 1), haze: 0.002,
  back: { top: lin('#F3E8D6'), bot: lin('#F3E8D6'), glow: lin('#000000'), band: 0.5 },
};
/** Lake as an iris: turquoise shallows, deep blue water, iron red winding out of the middle */
const EYE_FRAG = /* glsl */ `
${WORLD}
varying vec3 vP;
varying float vDist;
vec2 twist(vec2 p, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
void main() {
  vec2 p = vP.xz / 5.15;
  float r = length(p);
  vec2 q = twist(p, 4.4 * exp(-r * 1.5));
  vec2 w = vec2(fbm(q * 2.1 + 3.1), fbm(q * 2.1 + vec2(8.2, 1.7))) - 0.5;
  float m = fbm(q * 2.4 + w * 2.8);
  float fine = fbm(q * 7.0 + w * 6.0), silk = fbm(vec2(atan(q.y, q.x) * 2.0, r * 9.0) + w * 5.0);
  float k = 1.02 - r * 1.42 + (m - 0.5) * 2.5;
  float red = smoothstep(0.0, 0.08, k), veil = smoothstep(-0.30, 0.05, k) * (1.0 - red);
  vec3 sea = mix(vec3(0.002, 0.040, 0.105), vec3(0.004, 0.165, 0.235), smoothstep(0.35, 0.98, r + 0.25 * (fine - 0.5)));
  sea = mix(sea, vec3(0.03, 0.42, 0.42), smoothstep(0.84, 1.0, r) * 0.85);
  sea *= 0.85 + 0.35 * silk;
  vec3 rust = mix(vec3(0.12, 0.002, 0.005), vec3(0.50, 0.010, 0.010), smoothstep(0.32, 0.66, m * 0.5 + fine * 0.5));
  rust = mix(rust, vec3(0.72, 0.085, 0.02), 0.45 * smoothstep(0.56, 0.76, fine));
  rust = mix(rust, vec3(0.045, 0.002, 0.004), 0.9 * smoothstep(0.34, 0.05, r));
  vec3 alb = mix(sea, vec3(0.16, 0.012, 0.035), veil * 0.6);
  alb = mix(alb, rust, red);
  float s = 0.62 * (0.50 + 0.50 * sunlit(vP, vec3(0.0, 1.0, 0.0)));
  vec3 c = alb * (uSun * s + uSky * 0.6);
  c += uBone * red * (1.0 - smoothstep(0.02, 0.16, k)) * smoothstep(0.50, 0.66, fine) * 0.6;
  gl_FragColor = vec4(c, 1.0);
}`;
/** `top`: drawn over the relief, to cover slivers of the bed that poke through open water */
const EyeLake: React.FC<{ radius: number; top?: boolean }> = ({ radius, top = false }) => {
  const { world } = useStage();
  const mesh = useMemo(() => {
    const g = new THREE.CircleGeometry(radius, 128);
    g.rotateX(-Math.PI / 2);
    g.translate(0, WATER_Y + 0.004, 0);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: EYE_FRAG, uniforms: { ...world }, depthTest: !top }));
    m.frustumCulled = false;
    m.renderOrder = top ? 3 : 2;
    return m;
  }, [world, radius, top]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }, [mesh]);
  return <primitive object={mesh} />;
};

const INK = '#2A0E10';
const BLOOD = '#B00D12';
const LINES: { text: string; face: keyof typeof FACES; size: number; color: string; gap: number; track: string }[] = [
  { text: 'This lake killed', face: 'Fraunces', size: 108, color: INK, gap: 0, track: '-0.03em' },
  { text: '1,746', face: 'Corben', size: 266, color: BLOOD, gap: 32, track: '-0.01em' },
  { text: 'in one night.', face: 'Fraunces', size: 131, color: INK, gap: 60, track: '-0.03em' },
];

/** 16:9 documentary cover: straight down on the crater, an eye of iron red opening in turquoise water */
export const LakeNyosDocCover: React.FC = () => {
  const ready = useFaces();
  // Seen from the north, so the words sit on calm ground
  const target: Vec3 = [4.25, 1.6, -0.1];
  return (
    <AbsoluteFill style={{ backgroundColor: '#F3E8D6' }}>
      <NyosStage camera={{ target, position: [4.25, 27, -4.6], fov: 30 }} look={NOON} time={4} exposure={1} vignette={0} floor={0} bloom={0.12}>
        <NyosModel state={{ low: '#9C8068', high: '#EADBC3', line: 0.3, linePx: 1.2 }} />
        <EyeLake radius={6.2} />
        <EyeLake radius={5} top />
      </NyosStage>
      {ready ? (
        <div style={{ position: 'absolute', left: 78, top: 0, height: 1080, display: 'flex', flexDirection: 'column', justifyContent: 'center', whiteSpace: 'nowrap' }}>
          {LINES.map(({ text, face, size, color, gap, track }) => (
            <div key={text} style={{ fontFamily: face, fontSize: size, lineHeight: 0.96, letterSpacing: track, marginTop: gap, color }}>{text}</div>
          ))}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
