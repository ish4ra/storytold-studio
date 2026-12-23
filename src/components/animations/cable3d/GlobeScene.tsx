import React, { useMemo } from 'react';
import * as THREE from 'three';
import { easeInOutCubic, easeInOutSine, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { MarineSnow } from './CableParts';
import { CableStage, useStage } from './CableStage';
import { CUES } from './cues';
import { mulberry } from './geometry';
import globe from './globeData.json';
import { CYAN, FIBER_WHITE, lin, NOISE, PULSE } from './shaders';
import { ring, SceneProps, useClock } from './util';

const RAD = Math.PI / 180;
/** lon/lat (degrees) to a point on the unit globe, east to the right when north is up */
export const onGlobe = (lon: number, lat: number, r = 1): Vec3 => [
  r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
  r * Math.sin(lat * RAD),
  -r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
];
/** The signal wave starts mid-Atlantic, where the camera leaves the seabed */
const ORIGIN: [number, number] = [-34, 41];

function landTexture(): THREE.CanvasTexture {
  const W = 4096;
  const H = 2048;
  const draw = (blur: number) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    if (blur) g.filter = `blur(${blur}px)`;
    g.fillStyle = '#fff';
    g.beginPath();
    for (const r of globe.coast) {
      for (let i = 0; i < r.length; i += 2) {
        const x = ((r[i] / 10 + 180) / 360) * W;
        const y = ((90 - r[i + 1] / 10) / 180) * H;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.closePath();
    }
    g.fill('evenodd');
    return g.getImageData(0, 0, W, H);
  };
  // R = land, G = soft land for the coastal shelf glow
  const sharp = draw(0);
  const soft = draw(14);
  for (let i = 0; i < sharp.data.length; i += 4) sharp.data[i + 1] = soft.data[i];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  (c.getContext('2d') as CanvasRenderingContext2D).putImageData(sharp, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const EARTH_FRAG = /* glsl */ `
uniform float uRim;
uniform sampler2D uLand;
uniform vec3 uCyan;
uniform float uTime;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying float vDist;
${NOISE}
void main() {
  vec3 p = normalize(vP);
  float lon = atan(-p.z, p.x);
  float lat = asin(p.y);
  vec2 uv = vec2(lon / 6.2831853 + 0.5, lat / 3.14159265 + 0.5);
  // Explicit gradients hide the seam at the date line
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  if (abs(dx.x) > 0.5) dx.x = 0.0;
  if (abs(dy.x) > 0.5) dy.x = 0.0;
  vec2 land = textureGrad(uLand, uv, dx, dy).rg;
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float nv = max(dot(n, v), 0.0);
  float key = max(dot(n, normalize(vec3(-0.55, 0.60, 0.58))), 0.0);
  vec2 g = vec2(lon * cos(lat), lat);
  float relief = fbm(g * 22.0) * 0.6 + fbm(g * 70.0) * 0.4;
  float close = exp(-max(vDist, 0.0) * 2.2);
  // Ocean floor: ridged bathymetry that sharpens as we get close
  float ridge = 1.0 - abs(2.0 * fbm(g * 15.0 + 3.0) - 0.95);
  vec3 sea = vec3(0.0016, 0.0085, 0.0125) * (0.6 + 1.6 * key) + uCyan * 0.020 * pow(ridge, 5.0) * (0.5 + key);
  sea += uCyan * 0.05 * close * pow(fbm(g * 160.0), 2.0);
  sea += uCyan * 0.075 * land.g * (1.0 - land.r) * (0.35 + key);
  // Land: dark machined steel under a fine dot lattice
  float rows = lat * 150.0;
  float cols = lon * cos((floor(rows) + 0.5) / 150.0) * 150.0 + 0.5 * mod(floor(rows), 2.0);
  float dot1 = 1.0 - smoothstep(0.20, 0.36, length(vec2(fract(cols), fract(rows)) - 0.5));
  vec3 soil = vec3(0.030, 0.046, 0.054) * (0.35 + 1.9 * key) * (0.6 + 0.8 * relief) + vec3(0.10, 0.17, 0.19) * dot1 * (0.22 + 1.1 * key);
  vec3 c = mix(sea, soil, smoothstep(0.35, 0.65, land.r));
  // Crisp lit coastline
  float coast = smoothstep(0.15, 0.5, land.r) * (1.0 - smoothstep(0.5, 0.9, land.r));
  c += uCyan * 0.5 * coast * (0.4 + key);
  vec3 h = normalize(normalize(vec3(-0.55, 0.60, 0.58)) + v);
  c += vec3(0.25, 0.5, 0.6) * pow(max(dot(n, h), 0.0), 36.0) * 0.10 * (1.0 - land.r);
  c += uCyan * uRim * pow(1.0 - nv, 3.5) * (0.28 + 0.9 * max(dot(n, normalize(vec3(-0.7, 0.5, 0.1))), 0.0));
  gl_FragColor = vec4(c, 1.0);
}`;
const EARTH_VERT = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying float vDist;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vP = position;
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const HALO_FRAG = /* glsl */ `
uniform float uGain;
uniform vec3 uCyan;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying vec2 vUv;
void main() {
  float d = abs(dot(normalize(vN), normalize(vV)));
  float a = pow(smoothstep(0.0, 0.434, d), 4.6);
  float lit = 0.35 + 0.9 * max(dot(normalize(-vN), normalize(vec3(-0.6, 0.6, 0.0))), 0.0);
  gl_FragColor = vec4(uCyan * a * lit * 0.55 * uGain, 1.0);
}`;

const LINE_VERT = /* glsl */ `
attribute vec3 aTan;
attribute vec4 aInfo;   // side, arc length, seed, distance from origin
uniform float uWidth;
uniform float uPx;
varying vec4 vI;
varying float vFacing;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 t = normalize(mat3(modelViewMatrix) * aTan);
  vec3 side = normalize(cross(t, normalize(-mv.xyz)));
  float w = max(uWidth, 1.15 * -mv.z / uPx);
  mv.xyz += side * aInfo.x * w * 2.6;
  vI = aInfo;
  vFacing = dot(normalize(mat3(modelViewMatrix) * position), normalize(-mv.xyz));
  gl_Position = projectionMatrix * mv;
}`;
const LINE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFront;
uniform float uGain;
uniform vec3 uCyan;
uniform vec3 uWhite;
varying vec4 vI;
varying float vFacing;
${PULSE}
void main() {
  float x = abs(vI.x);
  float core = exp(-x * x * 16.0);
  float halo = exp(-x * x * 3.2) - 0.04;
  float on = smoothstep(0.0, 0.10, uFront - vI.w);
  float edge = exp(-pow((uFront - vI.w - 0.05) / 0.07, 2.0));
  float p = packet(vI.y, uTime, 2.6, 0.75, vI.z);
  vec3 c = uCyan * (0.42 * core + 0.10 * halo) * (0.55 + 0.75 * fract(vI.z * 5.1));
  c += (uWhite * 2.6 * core + uCyan * 1.3 * halo) * p;
  c += (uWhite * 1.4 * core + uCyan * halo) * edge;
  gl_FragColor = vec4(max(c, 0.0) * on * uGain * smoothstep(-0.02, 0.22, vFacing), 1.0);
}`;

const STRANDS = 3;
function buildLines(): THREE.BufferGeometry {
  const r = mulberry(1866); // the year the first lasting transatlantic cable went live
  const pos: number[] = [];
  const tan: number[] = [];
  const info: number[] = [];
  const idx: number[] = [];
  const o = new THREE.Vector3(...onGlobe(...ORIGIN));
  globe.routes.forEach((route) => {
    const n = route.length / 2;
    const ctrl = Array.from({ length: n }, (_, i) => new THREE.Vector3(...onGlobe(route[i * 2] / 10, route[i * 2 + 1] / 10)));
    if (n < 2) return;
    for (let s = 0; s < STRANDS; s++) {
      const seed = r();
      const amp = (s - 1) * (0.006 + 0.012 * r()) + (r() - 0.5) * 0.004;
      const curve = new THREE.CatmullRomCurve3(ctrl);
      const len = curve.getLength();
      const m = Math.max(6, Math.round(len / 0.018));
      const base = pos.length / 3;
      let arc = 0;
      let prev: THREE.Vector3 | null = null;
      const line = Array.from({ length: m + 1 }, (_, i) => {
        const k = i / m;
        const p = curve.getPoint(k).normalize();
        const t = curve.getTangent(k);
        // Strands share the landing points and spread apart at sea
        const off = new THREE.Vector3().crossVectors(p, t).normalize().multiplyScalar(amp * Math.pow(Math.sin(Math.PI * k), 0.6) * Math.min(1, len * 2));
        return p.add(off).normalize().multiplyScalar(1.0035 + 0.006 * Math.min(1, len) * Math.sin(Math.PI * k));
      });
      line.forEach((p, i) => {
        if (prev) arc += p.distanceTo(prev);
        prev = p;
        const t = line[Math.min(m, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize();
        const dist = Math.acos(Math.min(1, Math.max(-1, p.clone().normalize().dot(o)))) / Math.PI;
        for (const side of [-1, 1]) {
          pos.push(p.x, p.y, p.z);
          tan.push(t.x, t.y, t.z);
          info.push(side, arc * (s === 1 ? -1 : 1), seed, dist);
        }
        if (i) {
          const a = base + i * 2;
          idx.push(a - 2, a - 1, a, a, a - 1, a + 1);
        }
      });
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  return g;
}

const Earth: React.FC<{ front: number; gain: number; orbit: number }> = ({ front, gain, orbit }) => {
  const { time, pxScale } = useStage();
  const obj = useMemo(() => {
    const cyan = { value: lin(CYAN) };
    const group = new THREE.Group();
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 192, 128),
      new THREE.ShaderMaterial({ vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG, uniforms: { uLand: { value: landTexture() }, uRim: { value: 1 }, uCyan: cyan, uTime: { value: 0 } } })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(1.11, 96, 64),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec2 vUv; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vP = position; vUv = uv; gl_Position = projectionMatrix * mv; }',
        fragmentShader: HALO_FRAG,
        uniforms: { uCyan: cyan, uGain: { value: 1 } },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const lineMat = new THREE.ShaderMaterial({
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      uniforms: { uTime: { value: 0 }, uFront: { value: 0 }, uGain: { value: 1 }, uWidth: { value: 0.0011 }, uPx: { value: 1 }, uCyan: cyan, uWhite: { value: lin(FIBER_WHITE) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const lines = new THREE.Mesh(buildLines(), lineMat);
    lines.frustumCulled = false;
    lines.renderOrder = 6;
    // Landing stations
    const hubs = new THREE.BufferGeometry();
    hubs.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: globe.hubs.length / 2 }, (_, i) => onGlobe(globe.hubs[i * 2] / 10, globe.hubs[i * 2 + 1] / 10, 1.004)).flat(), 3));
    const hubMat = new THREE.ShaderMaterial({
      vertexShader: 'uniform float uPx; varying float vF; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = dot(normalize(mat3(modelViewMatrix) * position), normalize(-mv.xyz)); gl_PointSize = clamp(0.042 * uPx / -mv.z, 5.0, 90.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uCyan; uniform vec3 uWhite; uniform float uGain; varying float vF; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.5); float k = smoothstep(0.30, 0.18, r); gl_FragColor = vec4((uCyan * a * 0.7 + uWhite * k * 1.8) * smoothstep(0.0, 0.25, vF) * uGain, 1.0); }',
      uniforms: { uPx: { value: 1 }, uCyan: cyan, uWhite: { value: lin(FIBER_WHITE) }, uGain: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(hubs, hubMat);
    pts.renderOrder = 7;
    group.add(earth, halo, lines, pts);
    return { group, lineMat, hubMat, halo, earth };
  }, []);
  const u = obj.lineMat.uniforms;
  u.uTime.value = time;
  u.uFront.value = front;
  u.uGain.value = gain;
  u.uPx.value = pxScale;
  // From the seabed there is no atmosphere to see: the limb glow arrives with altitude
  obj.halo.material.uniforms.uGain.value = orbit;
  obj.earth.material.uniforms.uRim.value = 0.12 + 0.88 * orbit;
  obj.hubMat.uniforms.uPx.value = pxScale;
  obj.hubMat.uniforms.uGain.value = range(front, 0.1, 0.7);
  return <primitive object={obj.group} />;
};

export const Cable3DGlobalWeb: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const out = easeInOutCubic(range(t, -0.9, 4.6));
  const drift = easeInOutSine(range(t, 1.5, dur + 1));
  // Exponential dolly: the pull-back feels constant from the seabed to orbit
  const alt = 0.045 * Math.pow(4.35 / 0.045, out);
  const lon = lerp(-46, -30, out) + 26 * drift + 1.2 * t;
  // Climb over the busy North Atlantic corridor on the way out
  const lat = lerp(33, 20, out) + 11 * Math.sin(Math.PI * out) - 2 * drift;
  const eye = onGlobe(lon, lat, 1 + alt);
  const graze = 1 - range(out, 0.15, 0.75);
  const ahead = onGlobe(lon + 9 * graze, lat + 13 * graze, lerp(1, 0.0001, range(out, 0.35, 0.95)));
  const camera: CameraState = { position: eye, target: [ahead[0], ahead[1] - 0.26 * out ** 4, ahead[2]], fov: lerp(52, 41, out) };
  const front = lerp(0.06, 0.12, range(t, 0, CUES.globe.ignite)) + 1.0 * Math.pow(range(t, CUES.globe.ignite, 3.9), 1.25);
  return (
    <CableStage
      camera={camera}
      bloom={0.6}
      exposure={1.18}
      vignette={0.45}
      floor={0.5}
      water={{ top: '#010507', bottom: '#010406', haze: '#0a5a72', hazeGain: 0.1, hazePos: [0.42, 0.6], hazeSize: 0.6 }}
    >
      <Earth orbit={easeInOutSine(range(alt, 0.35, 2.2))} front={front} gain={1.0 + 1.2 * ring(t, CUES.globe.ignite, 3)} />
      <MarineSnow center={[0, 0, 0]} box={[14, 14, 14]} count={900} size={0.009} gain={0.55} drift={[0.01, 0.01, 0]} fog={0.0} />
    </CableStage>
  );
};
