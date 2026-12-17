import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
// v4.0: @remotion/three scenes need a real WebGL backend in headless Chromium
Config.setChromiumOpenGlRenderer('angle');
