import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { lin } from '../cable3d/shaders';
import { OVERLAY, useStage } from './NyosStage';
import type { Ring } from './NyosModel';
import { FACE_VERT, FOG_FRAG, FOG_VERT, LAKE_FRAG, MAX_RINGS, PLAIN_VERT, RELIEF_FRAG, RELIEF_VERT, SOFT, WORLD } from './shaders';
import { facesOf, mistOf, propsOf, tilesOf } from './sets';
import type { SetDef } from './sets';
import { terraceMeshes, WATER_Y } from './terrain';

type Uniforms = Record<string, THREE.IUniform>;

const CARD_VERT = /* glsl */ `
attribute vec3 aTint;
attribute vec4 aE;
attribute float aKind;
varying vec3 vP;
varying vec3 vN;
varying vec3 vT;
varying vec4 vE;
varying float vK;
varying float vDist;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vP = p.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vT = aTint; vE = aE; vK = aKind;
  vec4 mv = viewMatrix * p;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
/** Matte card with inked edges. `uLamp` lights the glass within a few units of a point from inside. */
const CARD_FRAG = /* glsl */ `
${WORLD}
uniform float uLine;
uniform vec4 uLamp;
uniform float uFill;
varying vec3 vP;
varying vec3 vN;
varying vec3 vT;
varying vec4 vE;
varying float vK;
varying float vDist;
void main() {
  vec3 n = normalize(vN);
  vec3 alb = vT * (0.90 + 0.2 * vnoise(vP.xz * 7.0 + vP.y * 5.0));
  vec2 m = vE.xz;
  float ink = 0.0;
  vec2 px = max(fwidth(m), vec2(1e-5));
  if (vK > 0.5 && vK < 1.5) {
    // Corrugated sheet
    float w = m.x / 0.11, fade = clamp(0.5 / (px.x / 0.11), 0.0, 1.0);
    alb *= 1.0 + 0.30 * sin(w * 6.2832) * smoothstep(0.15, 0.6, fade);
    ink = 0.35 * (1.0 - smoothstep(0.5, 1.5, abs(m.y - 0.72) / px.y));
  } else if (vK > 1.5 && vK < 2.5) {
    // Mud brick courses
    vec2 b = m / vec2(0.36, 0.155);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = fract(b), q = px / vec2(0.36, 0.155);
    float joint = max(1.0 - smoothstep(0.03, 0.03 + q.x * 1.5, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.07, 0.07 + q.y * 1.5, min(f.y, 1.0 - f.y)));
    float fade = 1.0 - smoothstep(0.10, 0.45, max(q.x, q.y));
    alb *= mix(1.0, (0.86 + 0.28 * h21(floor(b))) * (1.0 - 0.32 * joint), fade);
  } else if (vK > 3.5) {
    float w = m.x / 0.13;
    alb *= 0.86 + 0.28 * h21(vec2(floor(w), 3.0));
    ink = 0.10 * (1.0 - smoothstep(0.0, 1.2, min(fract(w), 1.0 - fract(w)) * 0.13 / px.x));
  }
  float s = max(dot(n, uSunDir), 0.0);
  if (s > 0.0) s *= sunlit(vP, n);
  // Ground contact
  float ao = 0.62 + 0.38 * smoothstep(0.0, 0.55, vE.z);
  vec3 c = alb * (uSun * s + mix(uGround, uSky, 0.5 + 0.5 * n.y) * ao + uFill);
  float lamp = uLamp.w * (1.0 - smoothstep(2.6, 3.4, distance(vP.xz, uLamp.xz)));
  if (vK > 2.5 && vK < 3.5) {
    vec3 v = normalize(cameraPosition - vP);
    c = vT * 0.6 + uHazeCol * 0.10 * pow(1.0 - max(dot(n, v), 0.0), 2.0);
    // Lamp light behind the glass, brightest low down where the flame stands
    c = mix(c, vec3(3.0, 1.32, 0.36) * (0.45 + 0.75 * exp(-pow((m.y - 0.10) / 0.22, 2.0))), lamp);
  }
  float d = min(min(vE.x / px.x, vE.y / max(fwidth(vE.y), 1e-5)), min(vE.z / px.y, vE.w / max(fwidth(vE.w), 1e-5)));
  float edge = 1.0 - smoothstep(0.6, 1.7, d);
  c += uBone * max(edge * 0.75, ink) * uLine * (0.22 + 0.78 * s) * (0.12 + 0.88 * smoothstep(0.02, 0.5, dot(uSun, vec3(0.33))));
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

const ROCK_FRAG = /* glsl */ `
${WORLD}
uniform vec3 uRock;
varying vec3 vP;
varying float vTop;
varying float vDist;
void main() {
  vec2 p = vP.xy;
  float depth = vTop - p.y;
  float warp = 1.5 * (fbm(vec2(p.x * 0.10, p.y * 0.05) + 4.0) - 0.5) * 2.0 + 0.35 * (fbm(p * 0.5) - 0.5);
  float q = (p.y + warp) / 0.78, id = floor(q), f = fract(q), w = max(fwidth(q), 1e-5);
  float tone = h21(vec2(id, 7.0));
  vec3 alb = uRock * (0.55 + 0.75 * tone) * (0.86 + 0.28 * vnoise(p * vec2(5.0, 17.0)));
  vec2 g = p * 6.5; g.x += 0.5 * mod(floor(g.y), 2.0);
  alb += uBone * 0.05 * (1.0 - smoothstep(0.10, 0.17, length(fract(g) - 0.5))) * step(0.68, tone);
  float line = (1.0 - smoothstep(0.7, 1.7, min(f, 1.0 - f) / w)) * (mod(id + 100.0, 5.0) < 0.5 ? 0.42 : 0.14);
  vec3 c = alb * (uSky * 0.95 + uSun * 0.16) + uBone * line * 0.28;
  float py = max(fwidth(p.y), 1e-5);
  c = mix(c, uBone * 0.95, (1.0 - smoothstep(2.0, 3.2, depth / py)) * 0.9);
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;
/** Deep water in section. Carbon dioxide glows crimson and methane amber, both dissolved below the same boundary. */
const DEEP_FRAG = /* glsl */ `
${WORLD}
uniform vec3 uLayer; // boundary height, CO2, methane
uniform float uBedY;
varying vec3 vP;
varying float vTop;
varying float vDist;
void main() {
  vec2 p = vP.xy;
  float dn = clamp((${WATER_Y.toFixed(3)} - p.y) / (${WATER_Y.toFixed(3)} - uBedY), 0.0, 1.0);
  vec3 c = mix(vec3(0.026, 0.085, 0.19), vec3(0.006, 0.015, 0.038), pow(dn, 0.55));
  float sh = pow(vnoise(vec2(p.x * 0.9 + p.y * 0.35, uTime * 0.08)), 2.0) * exp(-dn * 5.0);
  c += vec3(0.07, 0.15, 0.27) * sh * 0.7;
  float py = max(fwidth(p.y), 1e-5);
  float top = uLayer.x + 0.06 * sin(p.x * 0.9 + uTime * 0.5) + 0.04 * sin(p.x * 2.1 - uTime * 0.7);
  float y = top - p.y, deep = smoothstep(0.0, 0.10, y), k = clamp(y / max(uLayer.x - uBedY, 0.1), 0.0, 1.0);
  float sw = fbm(p * vec2(0.55, 1.5) + vec2(uTime * 0.07, 0.0));
  vec3 g = mix(uDeepRed * 0.34, uRust * 0.95, smoothstep(0.25, 0.85, k * 0.72 + (sw - 0.5) * 0.9 + 0.12));
  for (int i = 0; i < 2; i++) {
    float s = 5.5 + float(i) * 4.0;
    vec2 b = p * s + vec2(float(i) * 3.7, -uTime * 0.12), ib = floor(b);
    float on = step(0.58, h21(ib + 9.0));
    vec2 o = vec2(h21(ib), h21(ib + 31.0)) * 0.6 + 0.2;
    g += uMistCol * 0.36 * on * (1.0 - smoothstep(0.06, 0.15, length(fract(b) - o))) * (0.6 + 0.4 * sin(uTime * 2.0 + 6.28 * h21(ib + 5.0)));
  }
  c = mix(c, g, deep * uLayer.y);
  // Methane: larger amber motes and a warm veil through the same water
  vec3 a = uEmber * 0.55 * smoothstep(0.35, 0.8, fbm(p * vec2(0.5, 1.9) + vec2(-uTime * 0.09, 7.0)));
  for (int i = 0; i < 2; i++) {
    float s = 3.4 + float(i) * 2.2;
    vec2 b = p * s + vec2(float(i) * 5.1, -uTime * 0.30), ib = floor(b);
    float on = step(0.50, h21(ib + 17.0));
    vec2 o = vec2(h21(ib + 2.0), h21(ib + 41.0)) * 0.6 + 0.2;
    float r = length(fract(b) - o);
    a += vec3(2.6, 1.05, 0.24) * on * (1.0 - smoothstep(0.05, 0.12, r)) + uEmber * 0.5 * on * exp(-r * r * 38.0);
  }
  c += a * deep * uLayer.z;
  c += uBone * (1.0 - smoothstep(1.0, 2.4, abs(y) / py)) * 0.7 * max(uLayer.y, uLayer.z);
  c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, p.y - vTop);
  c = mix(c, uBone * 1.05, 1.0 - smoothstep(1.8, 3.0, (${WATER_Y.toFixed(3)} - p.y) / py));
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

export interface SetState {
  low?: string;
  high?: string;
  line?: number;
  linePx?: number;
  rings?: Ring[];
  red?: number;
  /** Gas sheet: front position along the set's `mist.arc`, thickness and density */
  front?: number;
  thick?: number;
  dense?: number;
  gasSpeed?: number;
  sheen?: number;
  /** Lamp behind the windows of the house at (x, z), power 0..1 */
  lamp?: { x: number; z: number; power: number };
  /** Section only: boundary height, then how loaded the deep water is with CO2 and methane (0..1) */
  layer?: { y: number; co2: number; methane: number; bed: number };
}

const useDisposable = (m: THREE.Material): void => useEffect(() => () => m.dispose(), [m]);
const cardMaterial = (world: Uniforms) =>
  new THREE.ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: CARD_FRAG, side: THREE.DoubleSide, uniforms: { ...world, uLine: { value: 1 }, uLamp: { value: new THREE.Vector4(0, 0, 0, 0) }, uFill: { value: 0 } } });

/** A card prop that moves: shares the look of the static ones */
export const CardMesh: React.FC<{ geometry: () => THREE.BufferGeometry; position?: [number, number, number]; rotation?: [number, number, number]; scale?: number; line?: number; fill?: number; visible?: boolean }> = ({
  geometry, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, line = 1, fill = 0, visible = true,
}) => {
  const { world } = useStage();
  const mat = useMemo(() => cardMaterial(world), [world]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(geometry, []);
  useDisposable(mat);
  mat.uniforms.uLine.value = line;
  mat.uniforms.uFill.value = fill;
  return <mesh geometry={geo} material={mat} position={position} rotation={rotation} scale={scale} visible={visible} frustumCulled={false} />;
};

/** Any landscape from `sets.ts`, posed by a plain `SetState` */
export const SetModel: React.FC<{ set: SetDef; state: SetState; cut?: boolean }> = ({ set, state, cut = false }) => {
  const { world, camera } = useStage();
  const kit = useMemo(() => {
    const relief = new THREE.ShaderMaterial({
      vertexShader: RELIEF_VERT, fragmentShader: RELIEF_FRAG, side: THREE.DoubleSide,
      uniforms: {
        ...world, uLow: { value: null }, uHigh: { value: null }, uLine: { value: 1 }, uLinePx: { value: 1.2 }, uWarm: { value: 0 }, uRingPx: { value: 2.4 },
        uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4()) },
      },
    });
    const lake = new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: LAKE_FRAG, uniforms: { ...world, uRed: { value: 0 }, uChurn: { value: 0 }, uSwirl: { value: 0 }, uBoil: { value: 0 }, uOpen: { value: 1 } } });
    const card = cardMaterial(world);
    const rock = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: ROCK_FRAG, side: THREE.DoubleSide, uniforms: { ...world, uRock: { value: lin('#4A3F39', 0.62) } } });
    const deep = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: DEEP_FRAG, side: THREE.DoubleSide, uniforms: { ...world, uLayer: { value: new THREE.Vector3(-99, 0, 0) }, uBedY: { value: -8 } } });
    const mist = new THREE.ShaderMaterial({
      vertexShader: FOG_VERT, fragmentShader: FOG_FRAG, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...world, uFront: { value: 0 }, uThick: { value: 0 }, uDense: { value: 1 }, uSpeed: { value: 0 }, uSheen: { value: 0 } },
    });
    const g = set.grid!, group = terraceMeshes(relief, tilesOf(set));
    const w = g.nx * g.dx, d = g.nz * g.dx, plane = new THREE.PlaneGeometry(w, d);
    plane.rotateX(-Math.PI / 2);
    plane.translate(g.x0 + w / 2, WATER_Y, g.z0 + d / 2);
    return { relief, lake, card, rock, deep, mist, group, plane };
  }, [world, set]);
  useEffect(() => () => [kit.relief, kit.lake, kit.card, kit.rock, kit.deep, kit.mist, kit.plane].forEach((o) => o.dispose()), [kit]);
  const eye = new THREE.Vector3(...camera.position);
  kit.group.children.forEach((m) => {
    m.visible = !(cut && m.userData.front);
    m.renderOrder = 1 + (m.userData.centre as THREE.Vector3).distanceTo(eye) * 0.01;
  });
  const r = kit.relief.uniforms;
  r.uLow.value = lin(state.low ?? '#2A2822');
  r.uHigh.value = lin(state.high ?? '#8E867B');
  r.uLine.value = state.line ?? 1;
  r.uLinePx.value = state.linePx ?? 1.15;
  (r.uRings.value as THREE.Vector4[]).forEach((v, i) => {
    const q = state.rings?.[i];
    if (q) v.set(q.x, q.z, q.pulse, q.alpha);
    else v.set(0, 0, 0, 0);
  });
  kit.lake.uniforms.uRed.value = state.red ?? 0;
  kit.card.uniforms.uLine.value = state.line ?? 1;
  (kit.card.uniforms.uLamp.value as THREE.Vector4).set(state.lamp?.x ?? 0, 0, state.lamp?.z ?? 0, state.lamp?.power ?? 0);
  if (state.layer) {
    (kit.deep.uniforms.uLayer.value as THREE.Vector3).set(state.layer.y, state.layer.co2, state.layer.methane);
    kit.deep.uniforms.uBedY.value = state.layer.bed;
  }
  const m = kit.mist.uniforms;
  m.uFront.value = state.front ?? 0;
  m.uThick.value = state.thick ?? 1;
  m.uDense.value = state.dense ?? 1;
  m.uSpeed.value = state.gasSpeed ?? 0.06;
  m.uSheen.value = state.sheen ?? 0;
  const props = propsOf(set), faces = cut ? facesOf(set) : null;
  const showMist = set.mist && state.front !== undefined && (state.thick ?? 1) > 0.001;
  return (
    <>
      <primitive object={kit.group} />
      {set.dry ? null : <mesh geometry={kit.plane} material={kit.lake} frustumCulled={false} />}
      {props ? <mesh geometry={props} material={kit.card} frustumCulled={false} /> : null}
      {faces ? <mesh geometry={faces.rock} material={kit.rock} frustumCulled={false} /> : null}
      {faces ? <mesh geometry={faces.water} material={kit.deep} frustumCulled={false} /> : null}
      {showMist ? <mesh geometry={mistOf(set)} material={kit.mist} onUpdate={(o) => o.layers.set(OVERLAY)} renderOrder={10} frustumCulled={false} /> : null}
    </>
  );
};

/** Headlight beam in mist: a soft additive cone from `from`, pointing along +x of its own frame */
export const Beam: React.FC<{ from: [number, number, number]; turn: number; length: number; radius: number; power: number; colour?: string }> = ({ from, turn, length, radius, power, colour = '#FFE2B0' }) => {
  const { world } = useStage();
  const kit = useMemo(() => {
    const g = new THREE.CylinderGeometry(radius, radius * 0.05, length, 64, 1, true);
    g.translate(0, length / 2, 0);
    g.rotateZ(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      vertexShader: PLAIN_VERT.replace('varying vec3 vP;', 'varying vec3 vP;\nvarying float vL;\nvarying float vZ;').replace('vec4 p = vec4(position, 1.0);', `vec4 p = vec4(position, 1.0);\n  vL = position.x / ${length.toFixed(3)};`).replace('vDist = length(mv.xyz);', 'vDist = length(mv.xyz);\n  vZ = -mv.z;'),
      fragmentShader: /* glsl */ `
${SOFT}
uniform vec3 uCol;
uniform float uPower;
varying vec3 vP;
varying vec3 vN;
varying float vL;
varying float vZ;
void main() {
  if (sceneZ() < vZ) discard;
  float f = abs(dot(normalize(vN), normalize(cameraPosition - vP)));
  float a = pow(f, 2.4) * pow(1.0 - vL, 1.6) * smoothstep(0.0, 0.03, vL) * uPower;
  gl_FragColor = vec4(uCol * a, 0.0);
}`,
      uniforms: { ...world, uCol: { value: lin(colour) }, uPower: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    return { g, m };
  }, [world, colour, length, radius]);
  useEffect(() => () => { kit.g.dispose(); kit.m.dispose(); }, [kit]);
  kit.m.uniforms.uPower.value = power;
  return <mesh geometry={kit.g} material={kit.m} position={from} rotation={[0, turn, -0.03]} onUpdate={(o) => o.layers.set(OVERLAY)} renderOrder={15} visible={power > 0.002} frustumCulled={false} />;
};
