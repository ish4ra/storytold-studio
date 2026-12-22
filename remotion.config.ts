import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);

// WebGL for @remotion/three scenes (brain3d-*). macOS/GPU machines use ANGLE; headless Linux
// boxes without a GPU fall back to SwiftShader-over-ANGLE. Override with REMOTION_GL=angle|swangle|egl|...
const glOverride = process.env.REMOTION_GL as Parameters<typeof Config.setChromiumOpenGlRenderer>[0] | undefined;
Config.setChromiumOpenGlRenderer(glOverride || (process.platform === 'darwin' ? 'angle' : 'swangle'));

// Optional custom Chromium (e.g. a preinstalled headless shell on cloud machines)
if (process.env.REMOTION_BROWSER) {
  Config.setBrowserExecutable(process.env.REMOTION_BROWSER);
}
