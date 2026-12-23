import React, { useMemo } from 'react';
import * as THREE from 'three';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { buildBeam, Glows, MarineSnow } from './CableParts';
import { CableStage, useStage } from './CableStage';
import { CUES } from './cues';
import { box, merge, mulberry, pipe, place, plate, rod, surfaceTexture, sweep, turned } from './geometry';
import { CYAN, lin, NOISE, PULSE } from './shaders';
import { ring, SceneProps, shake, slamTo, useClock } from './util';

const C = CUES.plow;
const V_DROP = 0.9;
const V_CUT = 2.0;
/** Distance towed (ground speed steps up once the share bites) */
const towed = (t: number) => (t < C.bites ? V_DROP * t : V_DROP * C.bites + V_CUT * (t - C.bites));
/** Ground coordinate where the trench begins */
const START = towed(C.bites) + 0.55;
const FOLD_X = -4.4;

// ---------------------------------------------------------------- seabed being cut, held open, and folded shut
const GROUND = /* glsl */ `
uniform float uTow;
uniform float uCut;    // ground x where the trench starts
uniform float uFold;   // machine-frame x where the spoil has folded back
uniform float uThud;
${NOISE}
float ground(vec2 p) {
  float gx = p.x + uTow;
  float az = abs(p.y);
  float lump = fbm(vec2(gx, p.y) * 2.6);
  float h = 0.045 * sin(gx * 2.6 + 1.4 * vnoise(vec2(gx, p.y) * 0.6) + p.y * 0.5) + 0.16 * (fbm(vec2(gx, p.y) * 0.45) - 0.5);
  float worked = smoothstep(uCut - 0.35, uCut + 0.35, gx) ;
  float open = worked * smoothstep(0.75, -0.35, p.x);
  float fold = smoothstep(uFold + 1.3, uFold - 1.3, p.x + 0.5 * (vnoise(vec2(gx * 1.7, p.y * 2.0)) - 0.5));
  float wall = 0.40 + 0.05 * (vnoise(vec2(gx * 3.0, 1.0)) - 0.5);
  float cutH = -0.82 * (1.0 - smoothstep(wall, wall + 0.24, az));
  float berm = (0.34 + 0.16 * lump) * exp(-pow((az - 1.02) / 0.25, 2.0));
  float filled = (0.13 + 0.10 * lump) * exp(-pow(az / 0.85, 4.0));
  h = mix(h, h * smoothstep(0.35, 1.5, az) + mix(cutH + berm, filled, fold), open);
  // Skids press two smooth runways into the sand
  float rut = smoothstep(0.30, 0.18, abs(az - 1.62)) * smoothstep(2.6, 1.4, p.x) * smoothstep(uCut - 2.2, uCut - 1.2, gx);
  h = mix(h, -0.055, rut * 0.85);
  h += uThud * 0.05 * sin(length(p) * 6.0 - uThud * 9.0) * exp(-length(p) * 0.5);
  return h;
}`;
const Ground: React.FC<{ t: number }> = ({ t }) => {
  const obj = useMemo(() => {
    const nx = 440;
    const nz = 260;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1;
      const x = -2 + Math.sign(u) * Math.pow(Math.abs(u), 1.6) * 26;
      for (let j = 0; j <= nz; j++) {
        const w = (j / nz) * 2 - 1;
        pos.push(x, 0, Math.sign(w) * Math.pow(Math.abs(w), 2.0) * 20);
      }
    }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = i * (nz + 1) + j;
        idx.push(a, a + 1, a + nz + 1, a + nz + 1, a + 1, a + nz + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const uniforms = { uTow: { value: 0 }, uCut: { value: START }, uFold: { value: FOLD_X }, uThud: { value: 0 } };
    const mat = new THREE.MeshStandardMaterial({ color: '#8f8468', roughness: 0.95, metalness: 0, envMapIntensity: 0.35 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${GROUND}\nvarying vec2 vP;\nvarying float vH;`)
        .replace(
          '#include <beginnormal_vertex>',
          `float gh = ground(position.xz);
           vec3 objectNormal = normalize(vec3(gh - ground(position.xz + vec2(0.035, 0.0)), 0.035, gh - ground(position.xz + vec2(0.0, 0.035))));
           vP = position.xz; vH = gh;`
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, gh, position.z);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uTow;\nvarying vec2 vP;\nvarying float vH;\n${NOISE}`)
        .replace(
          '#include <color_fragment>',
          `vec2 q = vP + vec2(uTow, 0.0);
           float g1 = vnoise(q * 46.0), g2 = fbm(q * 3.0);
           diffuseColor.rgb *= (0.62 + 0.34 * g1 + 0.5 * (g2 - 0.45)) * mix(vec3(0.42, 0.44, 0.46), vec3(1.0), smoothstep(-0.75, 0.02, vH));`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `float bE = 0.02;
           float b0 = fbm(q * 7.0) + 0.35 * vnoise(q * 34.0);
           vec3 bN = vec3(b0 - fbm((q + vec2(bE, 0.0)) * 7.0) - 0.35 * vnoise((q + vec2(bE, 0.0)) * 34.0), 0.0, b0 - fbm((q + vec2(0.0, bE)) * 7.0) - 0.35 * vnoise((q + vec2(0.0, bE)) * 34.0));
           normal = normalize(normal + mat3(viewMatrix) * bN * 1.1);`
        );
    };
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.frustumCulled = false;
    return { m, uniforms };
  }, []);
  obj.uniforms.uTow.value = towed(t);
  // The folding front only exists once the backfill blades close
  obj.uniforms.uFold.value = lerp(-26, FOLD_X, easeOutCubic(range(t, C.backfill - 0.15, C.backfill + 1.1)));
  obj.uniforms.uThud.value = ring(t, C.bites, 3.5);
  return <primitive object={obj.m} />;
};

// ---------------------------------------------------------------- the plow
interface Plow {
  body: THREE.Group;
  share: THREE.Group;
  wings: THREE.Group[];
  lamps: Vec3[];
  tailLamps: Vec3[];
}
function hazard(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#f2a900';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#0c0d0e';
  for (let i = -2; i < 4; i++) {
    g.beginPath();
    g.moveTo(i * 64, 128);
    g.lineTo(i * 64 + 32, 128);
    g.lineTo(i * 64 + 160, 0);
    g.lineTo(i * 64 + 128, 0);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1.6, 1.6);
  return t;
}

function buildPlow(): Plow {
  // Paint worn back to steel and stained by silt, procedurally
  const paint = new THREE.MeshStandardMaterial({ color: '#f5a300', metalness: 0.12, roughness: 0.4, bumpMap: surfaceTexture('pitted'), bumpScale: 0.25 });
  paint.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `float wn = fbm(vL.xy * 2.2 + vL.z * 1.7);
         float grime = smoothstep(0.75, -0.1, vL.y) * 0.55 + 0.35 * smoothstep(0.5, 0.72, wn);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.075, 0.04), grime * 0.75);
         float chip = smoothstep(0.66, 0.70, fbm(vL.xy * 6.0 + vL.zx * 5.0));
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.05, 0.055), chip);`
      );
  };
  const steel = new THREE.MeshStandardMaterial({ color: '#aab5bb', metalness: 1, roughness: 0.32, bumpMap: surfaceTexture('brushed'), bumpScale: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: '#12181b', metalness: 0.5, roughness: 0.45 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#090c0e', metalness: 0, roughness: 0.55 });
  const stripes = new THREE.MeshStandardMaterial({ map: hazard(), metalness: 0.1, roughness: 0.45 });
  const body = new THREE.Group();
  const add = (parts: THREE.BufferGeometry[], m: THREE.Material, to: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(merge(parts), m);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
  };

  // Sled runners with upswept noses
  const runner: [number, number][] = [[-2.5, 0], [1.9, 0], [2.6, 0.18], [3.15, 0.62], [3.3, 0.98], [3.12, 1.02], [2.75, 0.62], [2.2, 0.34], [-2.35, 0.3], [-2.6, 0.18]];
  const frame: THREE.BufferGeometry[] = [];
  const detail: THREE.BufferGeometry[] = [];
  const pipes: THREE.BufferGeometry[] = [];
  const shiny: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const z = s * 1.62;
    frame.push(plate(runner, 0.62, z, 0.05));
    shiny.push(box([4.5, 0.05, 0.66], [-0.3, 0.015, z]));
    // Side trusses: tapered cheek plates with lightening holes
    frame.push(
      plate([[-2.2, 0.3], [2.1, 0.3], [2.35, 0.95], [1.5, 1.95], [-1.2, 1.95], [-2.35, 1.1]], 0.16, s * 1.28, 0.035, [
        [-1.35, 0.98, 0.33], [-0.35, 1.08, 0.38], [0.72, 1.08, 0.38], [1.6, 0.85, 0.24],
      ])
    );
    for (const x of [-1.8, -0.6, 0.6, 1.7]) frame.push(box([0.2, 0.62, 0.34], [x, 0.55, s * 1.46], undefined, 0.04));
    // Hydraulic rams lifting the share
    detail.push(rod([-1.05, 2.12, s * 0.78], [0.05, 1.62, s * 0.78], 0.135, 18));
    shiny.push(rod([0.05, 1.62, s * 0.78], [0.95, 1.2, s * 0.78], 0.07, 14));
    detail.push(rod([-1.05, 2.12, s * 0.64], [-1.05, 2.12, s * 0.92], 0.17, 16), rod([0.95, 1.2, s * 0.64], [0.95, 1.2, s * 0.92], 0.14, 16));
    // Hoses
    pipes.push(pipe([[-1.0, 2.25, s * 0.78], [-0.6, 2.65, s * 0.9], [0.1, 2.5, s * 1.0], [0.55, 2.05, s * 1.12], [0.9, 1.9, s * 1.15]], 0.045));
    pipes.push(pipe([[-1.5, 2.15, s * 0.9], [-1.9, 2.3, s * 1.05], [-2.3, 1.8, s * 1.1], [-2.35, 1.2, s * 1.0], [-2.7, 0.9, s * 0.8]], 0.05));
    // Bolt rows
    for (let x = -2.0; x <= 1.95; x += 0.33) detail.push(rod([x, 0.42, s * 1.36], [x, 0.42, s * 1.395], 0.035, 6));
    for (let x = -1.1; x <= 1.4; x += 0.31) detail.push(rod([x, 1.83, s * 1.36], [x, 1.83, s * 1.395], 0.035, 6));
    // Tow bridle to the ship
    shiny.push(rod([3.12, 0.82, z], [9.5, 3.9, 0], 0.045, 8));
    detail.push(rod([3.12, 0.82, z - 0.2], [3.12, 0.82, z + 0.2], 0.1, 14));
  }
  // Cross members and top deck
  frame.push(box([0.42, 0.42, 2.7], [1.75, 1.55, 0], undefined, 0.06), box([0.42, 0.42, 2.7], [-1.95, 1.15, 0], undefined, 0.06));
  frame.push(box([2.3, 0.16, 2.5], [-0.05, 2.0, 0], undefined, 0.05));
  // Control pod, valve pack, sonar head
  detail.push(rod([-0.95, 2.42, -0.55], [0.55, 2.42, -0.55], 0.3, 28), rod([-1.0, 2.42, -0.55], [-0.93, 2.42, -0.55], 0.35, 28), rod([0.53, 2.42, -0.55], [0.6, 2.42, -0.55], 0.35, 28));
  detail.push(box([0.75, 0.42, 0.6], [-0.4, 2.3, 0.55], undefined, 0.05), rod([0.9, 2.1, 0.75], [0.9, 2.95, 0.75], 0.05, 10));
  detail.push(place(new THREE.SphereGeometry(0.15, 20, 14), [0.9, 3.0, 0.75]));
  // Bellmouth that swallows the cable
  const bell = turned([[-0.9, 0.2], [-0.2, 0.22], [0.25, 0.3], [0.55, 0.5], [0.68, 0.72], [0.62, 0.76], [0.45, 0.56], [0.2, 0.38], [-0.25, 0.3], [-0.9, 0.28], [-0.9, 0.2]].reverse() as [number, number][], 64);
  shiny.push(place(bell, [2.35, 2.22, 0], [0, 0, 0.38]));
  frame.push(plate([[1.55, 1.7], [2.35, 1.7], [2.6, 2.05], [1.9, 2.1]], 0.9, 0, 0.04));
  // Light bars
  frame.push(rod([2.05, 1.95, -1.25], [2.05, 1.95, 1.25], 0.055, 10), rod([-2.1, 2.05, -1.15], [-2.1, 2.05, 1.15], 0.055, 10));
  for (const s of [1, -1]) frame.push(rod([-2.0, 1.35, s * 1.1], [-2.1, 2.05, s * 1.1], 0.05, 8));
  const lamps: Vec3[] = [[2.2, 1.95, 1.05], [2.2, 1.95, -1.05]];
  const tailLamps: Vec3[] = [[-2.25, 2.05, 0.85], [-2.25, 2.05, -0.85]];
  for (const [x, y, z] of lamps) detail.push(rod([x - 0.2, y, z], [x, y - 0.04, z], 0.1, 18, 0.17));
  for (const [x, y, z] of tailLamps) detail.push(rod([x + 0.2, y, z], [x, y - 0.06, z], 0.1, 18, 0.17));
  add(frame, paint);
  add(detail, dark);
  add(pipes, rubber);
  add(shiny, steel);
  add([box([0.05, 0.3, 2.45], [-2.18, 1.15, 0]), box([0.05, 0.3, 2.45], [1.985, 1.55, 0])], stripes);

  // The share: curved, polished cutting edge under the frame (pivots down and locks)
  const share = new THREE.Group();
  share.position.set(0.95, 1.25, 0);
  const blade: [number, number][] = [[0.15, 0.1], [0.32, -0.55], [0.55, -1.05], [0.98, -1.62], [1.18, -2.02], [0.35, -2.05], [-0.95, -2.02], [-1.15, -1.75], [-1.05, -0.6], [-0.75, 0.1]];
  add([plate(blade, 0.42, 0, 0.09, [[-0.35, -0.35, 0.16]])], paint, share);
  add([plate([[0.4, -0.75], [0.62, -1.05], [1.05, -1.62], [1.36, -2.08], [0.2, -2.09], [0.62, -1.6], [0.35, -1.05]], 0.5, 0, 0.05)], steel, share);
  add([rod([0, 0, -0.95], [0, 0, 0.95], 0.13, 20)], steel, share);
  body.add(share);

  // Backfill blades behind the share fold the spoil in
  const wings = [1, -1].map((s) => {
    const w = new THREE.Group();
    w.position.set(-2.55, 0.55, s * 1.12);
    add([plate([[-1.75, -0.42], [0.05, -0.3], [0.05, 0.28], [-1.6, 0.18]], 0.09, 0, 0.03)], paint, w);
    add([rod([0, -0.35, 0], [0, 0.42, 0], 0.09, 16)], steel, w);
    body.add(w);
    return w;
  });
  return { body, share, wings, lamps, tailLamps };
}

/** Cable: down from the ship, through the bellmouth and share, laid along the trench floor */
const CABLE = new THREE.CatmullRomCurve3(
  [[14, 9.6, 0], [8, 6.1, 0], [4.6, 3.75, 0], [2.7, 2.45, 0], [1.3, 1.55, 0], [0.0, 0.35, 0], [-1.0, -0.42, 0], [-2.0, -0.66, 0], [-3.4, -0.69, 0], [-6, -0.69, 0], [-12, -0.69, 0], [-26, -0.69, 0]].map((p) => new THREE.Vector3(...(p as Vec3))),
  false,
  'centripetal'
);
const LaidCable: React.FC<{ t: number }> = ({ t }) => {
  const obj = useMemo(() => {
    const g = sweep((u) => CABLE.getPointAt(u).toArray() as Vec3, { radius: 0.13, segs: 420, radial: 20 });
    const uniforms = { uTow: { value: 0 }, uTime: { value: 0 }, uGlow: { value: lin(CYAN) } };
    const mat = new THREE.MeshStandardMaterial({ color: '#1a2125', roughness: 0.45, metalness: 0.05 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS;\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = vec2(uv.x, aS);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vC;\nuniform float uTow, uTime;\nuniform vec3 uGlow;\n${PULSE}`)
        .replace(
          '#include <color_fragment>',
          `float sL = vC.y - uTow;
           float yarn = fract((vC.x + sL * 0.55) * 14.0);
           float id = floor(mod((vC.x + sL * 0.55) * 14.0, 14.0));
           diffuseColor.rgb *= 0.45 + 0.75 * sin(3.14159 * yarn);
           if (id < 2.0) diffuseColor.rgb = vec3(0.70, 0.17, 0.015) * (0.45 + 0.6 * sin(3.14159 * yarn));`
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlow * (0.10 + 3.2 * packet(vC.y, uTime, 0.13, 0.9, 0.2));');
    };
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    return { m, uniforms };
  }, []);
  obj.uniforms.uTow.value = towed(t);
  obj.uniforms.uTime.value = t;
  return <primitive object={obj.m} />;
};

// ---------------------------------------------------------------- silt
const SILT = 1100;
const Silt: React.FC<{ t: number; lift: number }> = ({ t }) => {
  const { pxScale } = useStage();
  const obj = useMemo(() => {
    const r = mulberry(808);
    const rnd = Array.from({ length: SILT }, () => [r(), r(), r(), r(), r()]);
    const pts = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: `attribute vec2 aA; uniform float uPx; varying float vA;
          void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aA.y; gl_PointSize = min(aA.x * uPx / max(-mv.z, 0.1), 420.0); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 1.8); gl_FragColor = vec4(vec3(0.30, 0.26, 0.19), a * vA); }`,
        uniforms: { uPx: { value: 1 } },
        transparent: true,
        depthWrite: false,
      })
    );
    pts.frustumCulled = false;
    pts.renderOrder = 12;
    return { pts, rnd };
  }, []);
  const pos = new Float32Array(SILT * 3);
  const a = new Float32Array(SILT * 2);
  obj.rnd.forEach(([a1, a2, a3, a4, a5], i) => {
    const burst = i < 260;
    const tail = i >= 760;
    const life = burst ? 2.4 + a5 : 1.6 + 1.6 * a5;
    // Continuous emitters loop; the touchdown burst fires once
    const start = tail ? C.backfill : C.bites;
    const age = burst ? t - C.bites - a4 * 0.12 : ((t - start - a4 * life) % life + life) % life;
    const alive = burst ? age > 0 && age < life : t - start - a4 * life > 0;
    if (!alive) return;
    const k = age / life;
    const side = a1 < 0.5 ? -1 : 1;
    let p: Vec3;
    if (burst) {
      const ang = a2 * Math.PI * 2;
      const sp = 1.2 + 2.6 * a3;
      const d = sp * (1 - Math.exp(-age * 1.8)) * 0.9;
      p = [0.6 + Math.cos(ang) * (1.6 + d) - V_CUT * age * 0.75, 0.1 + 0.55 * a5 * (1 - Math.exp(-age * 1.5)), Math.sin(ang) * (1.4 + d)];
    } else if (tail) {
      p = [FOLD_X + 1.6 - 2.4 * a3 - V_CUT * age * 0.85, 0.1 + (0.2 + 0.5 * a5) * (1 - Math.exp(-age)), side * (1.0 - 0.7 * k + 0.4 * a2)];
    } else {
      p = [1.5 - 1.4 * a3 - V_CUT * age * 0.9, 0.05 + (0.15 + 0.75 * a5) * (1 - Math.exp(-age * 1.2)), side * (0.45 + 0.9 * a2 + 0.7 * k)];
    }
    pos.set(p, i * 3);
    a[i * 2] = (0.22 + 0.5 * a5) * (0.5 + 1.7 * k);
    a[i * 2 + 1] = (burst ? 0.2 : 0.085) * Math.min(1, k * 8) * Math.pow(1 - k, 1.3);
  });
  obj.pts.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  obj.pts.geometry.setAttribute('aA', new THREE.BufferAttribute(a, 2));
  (obj.pts.material as THREE.ShaderMaterial).uniforms.uPx.value = pxScale;
  return <primitive object={obj.pts} />;
};

const Machine: React.FC<{ t: number; hover: number }> = ({ t, hover }) => {
  const plow = useMemo(() => {
    const p = buildPlow();
    const warm = lin('#ffe2b4');
    p.lamps.forEach((l) => {
      const b = buildBeam(7.5, 1.7, warm);
      b.position.set(...l);
      b.rotation.z = -0.22;
      (b.material as THREE.ShaderMaterial).uniforms.uGain.value = 0.075;
      p.body.add(b);
    });
    p.tailLamps.forEach((l) => {
      const b = buildBeam(4.6, 1.2, warm);
      b.position.set(...l);
      b.rotation.set(0, 0, Math.PI + 0.62);
      (b.material as THREE.ShaderMaterial).uniforms.uGain.value = 0.075;
      p.body.add(b);
    });
    return p;
  }, []);
  const cut = range(t, C.bites, C.bites + 0.4);
  plow.body.position.y = hover + 0.012 * cut * Math.sin(t * 19) + shake(t, C.bites, 0.05);
  plow.body.rotation.z = 0.02 * (hover > 0 ? Math.sin(t * 2) : 0) + 0.006 * cut * Math.sin(t * 7.3) - 0.035 * ring(t, C.bites, 4);
  // Share swings down and locks on the clank
  plow.share.rotation.z = 0.95 * (1 - slamTo(t, C.shareLocks, 0.4, 1.8)) + shake(t, C.shareLocks, 0.05);
  const close = easeOutCubic(range(t, C.backfill - 0.3, C.backfill + 0.25));
  plow.wings.forEach((w, i) => (w.rotation.y = (i === 0 ? 1 : -1) * lerp(-0.12, 0.42, close)));
  const warm = lin('#ffe6bf');
  return (
    <>
      <primitive object={plow.body} />
      <Glows items={[...plow.lamps, ...plow.tailLamps].map((l) => ({ pos: [l[0], l[1] + hover, l[2]] as Vec3, size: 0.95, gain: 0.65, color: warm }))} />
    </>
  );
};

export const Cable3DSeaplowTrench: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const hover = t < C.bites ? 1.0 * (1 - slamTo(t, C.bites, C.bites, 1.7)) : 0;
  const swing = easeInOutCubic(range(t, 1.5, 5.6));
  const settle = easeInOutSine(range(t, 5.0, dur));
  // Hero three-quarter front, then around the flank to look down the open trench
  const az = lerp(lerp(0.98, 0.86, range(t, 0, 1.6)), -0.98, swing) - 0.28 * settle;
  const el = lerp(0.2, 0.52, swing) - 0.06 * settle;
  const r = lerp(lerp(14.6, 13.0, easeInOutSine(range(t, 0, 2))), 13.6, swing) - 1.4 * settle;
  const target: Vec3 = [lerp(0.75, -2.1, swing) - 0.5 * settle, lerp(1.15 + hover * 0.5, 0.25, swing) + shake(t, C.bites, 0.07) + shake(t, C.shareLocks, 0.025), 0];
  const camera: CameraState = {
    target,
    position: [target[0] + r * Math.cos(el) * Math.sin(az), target[1] + r * Math.sin(el), r * Math.cos(el) * Math.cos(az)],
    fov: 38,
  };
  return (
    <CableStage
      camera={camera}
      env={0.55}
      fog={0.034}
      fogColor="#03161c"
      lens={{ focus: r - 0.6, aperture: 5 }}
      bloom={lerp(0.36, 0.5, swing)}
      exposure={1.15}
      water={{ top: '#031319', bottom: '#03161c', haze: '#0d6a82', hazeGain: 0.2, hazePos: [0.5, 0.72], hazeSize: 0.55, rays: 0.35 }}
    >
      <directionalLight position={[-3, 11, 6]} intensity={1.25} color="#bfeeff" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.03} shadow-camera-left={-8} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} shadow-camera-near={1} shadow-camera-far={26} />
      <spotLight position={[2.2, 2.0 + hover, 0]} target-position={[7, -0.8, 0]} intensity={lerp(38, 60, swing)} angle={0.75} penumbra={0.9} decay={1.8} color="#ffe2b4" />
      <pointLight position={[-3.1, 1.9 + hover, 0]} intensity={lerp(8, 14, swing)} decay={1.7} color="#ffe2b4" />
      <pointLight position={[-7.5, 2.2, 0.4]} intensity={9} decay={1.7} color="#9fe6f7" />
      <directionalLight position={[-9, 3, -6]} intensity={0.9} color="#18b4d8" />
      <Ground t={t} />
      <Machine t={t} hover={hover} />
      <LaidCable t={t} />
      <Silt t={t} lift={0} />
      <MarineSnow center={[0, 2.5, 0]} box={[22, 9, 18]} count={1300} size={0.026} gain={0.9} drift={[-0.5, -0.05, 0.05]} fog={0.03} />
    </CableStage>
  );
};
