/** Everything the scenes are built from: metal parts, crystal, picture cards, lettering and points of light */
import React, { useEffect, useMemo } from 'react';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { merge, place, plate } from '../cable3d/geometry';
import { getHumanBrain } from '../dogs3d/brains';
import { DOT_FRAG, DOT_VERT } from '../sleepeat3d/shaders';
import { lathe, once } from '../vault3d/geometry';
import glyphs from './glyphs.json';
import { BRASS, CARD_FRAG, CARD_VERT, CRYSTAL, CRYSTAL_FRAG, CRYSTAL_VERT, GOLD, IVORY, SAPPHIRE, SOLID_FRAG, SOLID_VERT, THIN_FRAG } from './shaders';
import { CASTER, REFRACT, useStage } from './TimeStage';

export type RGB = readonly [number, number, number];
export const TAU = Math.PI * 2;
export const V = (p: Vec3) => new THREE.Vector3(...p);
export const T = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const quat = (r: Vec3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
export const pose = (p: Vec3, r: Vec3 = [0, 0, 0], s: number | Vec3 = 1) => new THREE.Matrix4().compose(V(p), quat(r), typeof s === 'number' ? new THREE.Vector3(s, s, s) : V(s));

interface Finish {
  base: RGB;
  metal?: boolean;
  rough: number;
  /** Lathe-turned faces around the part's own z axis */
  turn?: number;
  glow?: number;
}
export const FINISH = {
  gold: { base: GOLD, metal: true, rough: 0.06 },
  goldTurned: { base: GOLD, metal: true, rough: 0.12, turn: 1 },
  brass: { base: BRASS, metal: true, rough: 0.10, turn: 1 },
  champagne: { base: [0.98, 0.80, 0.55], metal: true, rough: 0.12, turn: 1 },
  blued: { base: [0.050, 0.200, 0.900], metal: true, rough: 0.10, glow: 0.12 },
  dial: { base: [0.016, 0.070, 0.400], metal: true, rough: 0.16, turn: 1, glow: 0.10 },
  ivory: { base: IVORY, rough: 0.12, glow: 0.10 },
  sapphire: { base: SAPPHIRE, rough: 0.02, glow: 0.55 },
  ink: { base: [0.012, 0.016, 0.030], rough: 0.25 },
} satisfies Record<string, Finish>;

export interface SolidProps {
  geo: THREE.BufferGeometry;
  look: Finish;
  glow?: number;
  position?: Vec3;
  rotation?: Vec3;
  quaternion?: THREE.Quaternion;
  scale?: number | Vec3;
  /** Many copies: one matrix each, optional colour multiplier and self light */
  copies?: THREE.Matrix4[];
  tint?: (i: number) => [number, number, number, number];
  cast?: boolean;
  order?: number;
}
export const Solid: React.FC<SolidProps> = ({ geo, look, glow = 0, position = [0, 0, 0], rotation, quaternion, scale = 1, copies, tint, cast = true, order = 0 }) => {
  const { world } = useStage(), count = copies?.length ?? 0;
  const mesh = useMemo(() => {
    const uniforms = { ...world, uBase: { value: new THREE.Vector3() }, uMetal: { value: 0 }, uRough: { value: 0 }, uTurn: { value: 0 }, uGlow: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, uniforms, side: THREE.DoubleSide });
    let g = geo;
    if (count) {
      g = geo.clone();
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    }
    const m = count ? new THREE.InstancedMesh(g, mat, count) : new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    return m;
  }, [world, geo, count]);
  useEffect(() => () => {
    (mesh.material as THREE.Material).dispose();
    if (mesh instanceof THREE.InstancedMesh) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }, [mesh]);
  if (cast) mesh.layers.enable(CASTER);
  else mesh.layers.disable(CASTER);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uBase.value.set(...look.base);
  u.uMetal.value = look.metal ? 1 : 0;
  u.uRough.value = look.rough;
  u.uTurn.value = look.turn ?? 0;
  u.uGlow.value = (look.glow ?? 0) + glow;
  if (copies) {
    const im = mesh as THREE.InstancedMesh, a = mesh.geometry.getAttribute('aTint') as THREE.BufferAttribute;
    copies.forEach((m, i) => {
      im.setMatrixAt(i, m);
      a.setXYZW(i, ...(tint?.(i) ?? [1, 1, 1, 0]));
    });
    im.instanceMatrix.needsUpdate = a.needsUpdate = true;
  }
  mesh.renderOrder = order;
  mesh.position.set(...position);
  if (quaternion) mesh.quaternion.copy(quaternion);
  else mesh.rotation.set(...(rotation ?? [0, 0, 0]));
  if (typeof scale === 'number') mesh.scale.setScalar(scale);
  else mesh.scale.set(...scale);
  return <primitive object={mesh} />;
};

// ------------------------------------------------------------------ the clock
const spin = (n: number, r: number, geo: () => THREE.BufferGeometry, skip: (i: number) => boolean = () => false) =>
  merge(Array.from({ length: n }, (_, i) => i).filter((i) => !skip(i)).map((i) => place(place(geo(), [0, r, 0]), [0, 0, 0], [0, 0, (-i / n) * TAU])));
const slab = (w: number, h: number, d: number, bevel: number, z = 0) => plate([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, z, bevel);

/** Radius 1. The bezel is a coin-edged gold ring, the chapter ring inside it carries sixty marks */
const bezelGeo = () => once('time-bezel', () => merge([
  lathe([[0.90, -0.075], [0.985, -0.075], [1.0, -0.055], [1.0, 0.030], [0.985, 0.050], [0.955, 0.058], [0.945, 0.085], [0.905, 0.095], [0.885, 0.080], [0.880, 0.040], [0.900, 0.020], [0.90, -0.075]], 200),
  spin(120, 1.0, () => slab(0.026, 0.026, 0.080, 0.008, -0.012)),
]));
const chapterGeo = () => once('time-chapter', () => lathe([[0.665, -0.05], [0.895, -0.05], [0.895, 0.012], [0.885, 0.020], [0.680, 0.020], [0.665, 0.010], [0.665, -0.05]], 200));
const minutesGeo = () => once('time-minutes', () => spin(60, 0.850, () => slab(0.010, 0.040, 0.022, 0.003, 0.026), (i) => i % 5 === 0));
const batonsGeo = () => once('time-batons', () => merge([
  spin(12, 0.785, () => slab(0.034, 0.150, 0.050, 0.010, 0.042), (i) => i === 0),
  place(slab(0.030, 0.150, 0.050, 0.010, 0.042), [-0.028, 0.785, 0]), place(slab(0.030, 0.150, 0.050, 0.010, 0.042), [0.028, 0.785, 0]),
]));
const jewelGeo = () => once('time-jewel', () => new THREE.SphereGeometry(1, 32, 20));
export const sphere = jewelGeo;
/** Dauphine hand, one unit long, pointing up */
const handGeo = (w: number) => once(`time-hand-${w}`, () => {
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.35, -0.16);
  shape.lineTo(w * 0.35, -0.16);
  shape.lineTo(w, 0.10);
  shape.lineTo(0.004, 1);
  shape.lineTo(-0.004, 1);
  shape.lineTo(-w, 0.10);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.002, bevelEnabled: true, bevelThickness: w * 0.42, bevelSize: w * 0.30, bevelSegments: 1 });
  return g;
});
const hubGeo = () => once('time-hub', () => lathe([[0.0, 0.050], [0.030, 0.050], [0.055, 0.038], [0.075, 0.020], [0.075, 0.0], [0.0, 0.0]], 48));
const secondGeo = () => once('time-second', () => merge([
  plate([[-0.007, -0.24], [0.007, -0.24], [0.004, 0.94], [-0.004, 0.94]], 0.012, 0, 0.003), place(lathe([[0.024, -0.006], [0.042, -0.006], [0.042, 0.006], [0.024, 0.006], [0.024, -0.006]], 32), [0, 0.66, 0]),
  place(lathe([[0, -0.006], [0.030, -0.006], [0.030, 0.006], [0, 0.006]], 32), [0, -0.24, 0]),
]));

export interface ClockProps {
  /** Closes the ring with a sapphire sunray dial */
  dial?: boolean;
  at?: Vec3;
  rotation?: Vec3;
  scale?: number;
  /** Turn of the whole ring, radians clockwise */
  turn?: number;
  /** Hands, radians clockwise from twelve; leave out for an open ring */
  hour?: number;
  minute?: number;
  second?: number;
  /** 0..1: light in the sapphire marks */
  light?: number;
}
const dialGeo = () => once('time-dial', () => new THREE.CylinderGeometry(0.90, 0.90, 0.02, 128).rotateX(Math.PI / 2));
export const Clock: React.FC<ClockProps> = ({ at = [0, 0, 0], rotation = [0, 0, 0], scale = 1, turn = 0, hour, minute, second, light = 0, dial = false }) => {
  const q = quat(rotation), m = new THREE.Matrix4().compose(V(at), q, new THREE.Vector3(scale, scale, scale));
  const part = (z: number, a: number, len = 1): Pick<SolidProps, 'position' | 'quaternion' | 'scale'> => ({
    position: T(new THREE.Vector3(0, 0, z).applyMatrix4(m)), quaternion: q.clone().multiply(quat([0, 0, -a])), scale: [scale * (len < 1 ? 0.5 + 0.5 * len : 1), scale * len, scale],
  });
  const gems = [3, 6, 9].map((i) => pose([0.785 * Math.sin((i / 12) * TAU), 0.785 * Math.cos((i / 12) * TAU), 0.105], [0, 0, 0], 0.026));
  gems.push(pose([0, 0.930, 0.105], [0, 0, 0], 0.036));
  return (
    <>
      {dial ? <Solid geo={dialGeo()} look={FINISH.dial} cast={false} {...part(-0.06, 0)} /> : null}
      <Solid geo={bezelGeo()} look={FINISH.gold} {...part(0, turn)} />
      <Solid geo={chapterGeo()} look={FINISH.champagne} {...part(0, turn)} />
      <Solid geo={minutesGeo()} look={FINISH.blued} {...part(0, turn)} />
      <Solid geo={batonsGeo()} look={FINISH.gold} {...part(0, turn)} />
      <Solid geo={jewelGeo()} look={FINISH.sapphire} glow={0.6 * light} copies={gems} {...part(0, turn)} />
      {hour === undefined ? null : <Solid geo={handGeo(0.055)} look={FINISH.gold} {...part(0.080, hour, 0.50)} />}
      {minute === undefined ? null : <Solid geo={handGeo(0.045)} look={FINISH.gold} {...part(0.120, minute, 0.76)} />}
      {second === undefined ? null : <Solid geo={secondGeo()} look={FINISH.blued} glow={0.25} {...part(0.165, second)} />}
      {minute === undefined ? null : <Solid geo={hubGeo()} look={FINISH.goldTurned} {...part(0.150, 0)} />}
    </>
  );
};

/** Spur gear of `n` teeth. Two gears mesh when they share `m` and stand (n1 + n2) * m / 2 apart */
export function gearGeo(n: number, m: number, thick: number, spokes: number): THREE.BufferGeometry {
  return once(`time-gear-${n}-${m}-${thick}-${spokes}`, () => {
    const r = (n * m) / 2, ro = r + m * 0.86, ri = r - m * 1.05, shape = new THREE.Shape(), step = TAU / n;
    for (let i = 0; i < n; i++) {
      const c = i * step;
      // Root, flank, crest, flank: slightly rounded crests, as cut in a real watch wheel
      ([[ri, -0.40], [ri, -0.31], [r, -0.215], [ro - m * 0.16, -0.125], [ro, -0.055], [ro, 0.055], [ro - m * 0.16, 0.125], [r, 0.215], [ri, 0.31], [ri, 0.40]] as [number, number][]).forEach(([rr, a], j) => {
        const x = rr * Math.cos(c + a * step), y = rr * Math.sin(c + a * step);
        if (i === 0 && j === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
    }
    shape.closePath();
    const rimIn = ri - Math.max(m * 0.9, r * 0.10), hub = Math.max(r * 0.26, m * 0.9);
    if (spokes > 0) for (let k = 0; k < spokes; k++) {
      const a0 = (k / spokes) * TAU, wide = 0.055 * r, h = new THREE.Path(), S = 14;
      const lo = (rr: number) => a0 + wide / rr, hi = (rr: number) => a0 + TAU / spokes - wide / rr;
      for (let j = 0; j <= S; j++) {
        const a = lo(rimIn) + ((hi(rimIn) - lo(rimIn)) * j) / S;
        if (j === 0) h.moveTo(rimIn * Math.cos(a), rimIn * Math.sin(a));
        else h.lineTo(rimIn * Math.cos(a), rimIn * Math.sin(a));
      }
      for (let j = S; j >= 0; j--) {
        const a = lo(hub) + ((hi(hub) - lo(hub)) * j) / S;
        h.lineTo(hub * Math.cos(a), hub * Math.sin(a));
      }
      h.closePath();
      shape.holes.push(h);
    }
    const bevel = Math.min(thick * 0.18, m * 0.12);
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 2, curveSegments: 12 });
    g.translate(0, 0, -thick / 2 + bevel);
    return merge([g, lathe([[0, thick * 0.95], [hub * 0.52, thick * 0.95], [hub * 0.60, thick * 0.85], [hub * 0.64, thick * 0.5], [hub * 0.64, 0], [0, 0]], 48)]);
  });
}

// ------------------------------------------------------------------ crystal
const crystalUniforms = () => ({
  uTint: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uInner: { value: new THREE.Vector3() }, uClear: { value: 0 }, uBend: { value: 0 }, uFade: { value: 1 }, uSpark: { value: 0 },
});
export interface CrystalLook {
  tint: RGB;
  deep: RGB;
  inner: RGB;
}
export const CRYSTALS = {
  ice: { tint: [0.80, 0.92, 1.0], deep: [0.10, 0.34, 0.95], inner: [0.25, 0.60, 1.5] },
  honey: { tint: [1.0, 0.92, 0.74], deep: [1.0, 0.56, 0.13], inner: [1.5, 0.80, 0.20] },
  dusk: { tint: [0.72, 0.84, 1.0], deep: [0.14, 0.24, 0.62], inner: [0.30, 0.45, 1.1] },
} satisfies Record<string, CrystalLook>;
/** The sculpted cortex in crystal. +z is the front of the head, so [0, PI / 2, 0] faces it right */
export const CrystalBrain: React.FC<{
  at?: Vec3; rotation?: Vec3; scale?: number; look?: CrystalLook;
  /** Solid glass that bends the room (needs `refract` on the stage), or a thin shell you can see into */
  solid?: boolean; bend?: number; spark?: number; fade?: number; order?: number;
}> = ({ at = [0, 0, 0], rotation = [0, 0, 0], scale = 1, look = CRYSTALS.ice, solid = false, bend = 0.10, spark = 0.6, fade = 1, order = 6 }) => {
  const { world } = useStage();
  const rig = useMemo(() => {
    const uniforms: Record<string, THREE.IUniform> = { ...world, ...crystalUniforms() }, group = new THREE.Group(), mats: THREE.Material[] = [];
    getHumanBrain().forEach((geo) => {
      const add = (side: THREE.Side, color: boolean, lift: number) => {
        const mat = new THREE.ShaderMaterial({ vertexShader: CRYSTAL_VERT, fragmentShader: color ? CRYSTAL_FRAG : 'void main() { gl_FragColor = vec4(1.0); }', uniforms, transparent: true, side, depthWrite: !color || solid, colorWrite: color });
        const m = new THREE.Mesh(geo, mat);
        m.frustumCulled = false;
        m.userData.lift = lift;
        if (solid) m.layers.set(REFRACT);
        if (solid || (color && side === THREE.FrontSide)) m.layers.enable(CASTER);
        mats.push(mat);
        group.add(m);
      };
      if (solid) add(THREE.FrontSide, true, 0);
      else {
        add(THREE.BackSide, true, 0);
        add(THREE.FrontSide, false, 0.1);
        add(THREE.FrontSide, true, 0.2);
      }
    });
    return { uniforms, group, mats };
  }, [world, solid]);
  useEffect(() => () => rig.mats.forEach((m) => m.dispose()), [rig]);
  const u = rig.uniforms;
  u.uTint.value.set(...look.tint);
  u.uDeep.value.set(...look.deep);
  u.uInner.value.set(...look.inner);
  u.uClear.value = solid ? 1 : 0;
  u.uBend.value = bend;
  u.uFade.value = fade;
  u.uSpark.value = spark;
  rig.group.children.forEach((c) => (c.renderOrder = order + c.userData.lift));
  rig.group.position.set(...at);
  rig.group.rotation.set(...rotation);
  rig.group.scale.setScalar(scale);
  rig.group.visible = fade > 0.01;
  return <primitive object={rig.group} />;
};

/** Thin blown glass: far wall, then near wall, both premultiplied */
export const ThinGlass: React.FC<{ geo: THREE.BufferGeometry; tint?: RGB; fade?: number; position?: Vec3; rotation?: Vec3; scale?: number | Vec3; order?: number }> = ({ geo, tint = CRYSTAL, fade = 1, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, order = 8 }) => {
  const { world } = useStage();
  const rig = useMemo(() => {
    const uniforms: Record<string, THREE.IUniform> = { ...world, uTint: { value: new THREE.Vector3() }, uFade: { value: 1 } }, group = new THREE.Group();
    for (const side of [THREE.BackSide, THREE.FrontSide]) {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: CRYSTAL_VERT, fragmentShader: THIN_FRAG, uniforms, transparent: true, depthWrite: false, side, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      m.frustumCulled = false;
      group.add(m);
    }
    return { uniforms, group };
  }, [world, geo]);
  useEffect(() => () => rig.group.children.forEach((c) => ((c as THREE.Mesh).material as THREE.Material).dispose()), [rig]);
  rig.uniforms.uTint.value.set(...tint);
  rig.uniforms.uFade.value = fade;
  // The far wall sits behind whatever the glass holds
  rig.group.children.forEach((c, i) => (c.renderOrder = i ? order : -10));
  rig.group.position.set(...position);
  rig.group.rotation.set(...rotation);
  if (typeof scale === 'number') rig.group.scale.setScalar(scale);
  else rig.group.scale.set(...scale);
  return <primitive object={rig.group} />;
};

// ------------------------------------------------------------------ picture cards
export const PICTURES = 7;
/** The picture every routine day shares */
export const ROUTINE = 7;
export const CARD = { w: 0.70, h: 0.50 } as const;
export interface Card {
  m: THREE.Matrix4;
  /** 0..6 a memory, 7 the routine */
  pic: number;
  /** 0 golden .. 1 sapphire */
  hue: number;
  grey?: number;
  fade?: number;
  light?: number;
  edge?: number;
  seed?: number;
}
const cardGeo = () => once('time-card', () => {
  const { w, h } = CARD, r = 0.095, b = 0.014, s = new THREE.Shape(), x = w - b, y = h - b;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.032, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -0.016);
  return g;
});
export const Cards: React.FC<{ cards: Card[]; max: number; order?: number; cast?: boolean }> = ({ cards, max, order = 4, cast = true }) => {
  const { world } = useStage();
  const mesh = useMemo(() => {
    const g = cardGeo().clone();
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
    const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: CARD_FRAG, uniforms: { ...world, uHalf: { value: new THREE.Vector2(CARD.w, CARD.h) } }, transparent: true }), max);
    m.frustumCulled = false;
    return m;
  }, [world, max]);
  useEffect(() => () => {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    mesh.dispose();
  }, [mesh]);
  if (cast) mesh.layers.enable(CASTER);
  else mesh.layers.disable(CASTER);
  const eye = world.uCam.value as THREE.Vector3, a = mesh.geometry.getAttribute('aA') as THREE.BufferAttribute, b = mesh.geometry.getAttribute('aB') as THREE.BufferAttribute, p = new THREE.Vector3();
  // Far to near, so every pane blends over the ones behind it
  const list = cards.filter((c) => (c.fade ?? 1) > 0.004).map((c) => ({ c, d: p.setFromMatrixPosition(c.m).distanceTo(eye) })).sort((x, y) => y.d - x.d).slice(-max);
  list.forEach(({ c }, i) => {
    mesh.setMatrixAt(i, c.m);
    a.setXYZW(i, c.pic, c.hue, c.grey ?? 0, c.fade ?? 1);
    b.setXYZW(i, c.light ?? 1, c.seed ?? 0, c.edge ?? 0, 0);
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = a.needsUpdate = b.needsUpdate = true;
  mesh.renderOrder = order;
  return <primitive object={mesh} />;
};

// ------------------------------------------------------------------ points of light
export type Put = (p: Vec3, c: RGB, k: number, size: number, cover?: number) => void;
export const Sprites: React.FC<{ n: number; each: (i: number, put: Put) => void; order?: number }> = ({ n, each, order = 10 }) => {
  const { world } = useStage();
  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('aShape', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms: { ...world }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    o.frustumCulled = false;
    return o;
  }, [n, world]);
  useEffect(() => () => {
    obj.geometry.dispose();
    (obj.material as THREE.Material).dispose();
  }, [obj]);
  obj.renderOrder = order;
  const [p, c, s] = ['position', 'aCol', 'aShape'].map((k) => obj.geometry.getAttribute(k) as THREE.BufferAttribute);
  for (let i = 0; i < n; i++) {
    c.setXYZW(i, 0, 0, 0, 0);
    s.setXY(i, 0, 0);
    each(i, (q, col, k, size, cover = 0.7) => {
      p.setXYZ(i, ...q);
      c.setXYZW(i, col[0], col[1], col[2], k);
      s.setXY(i, size, cover);
    });
  }
  p.needsUpdate = c.needsUpdate = s.needsUpdate = true;
  return <primitive object={obj} />;
};

// ------------------------------------------------------------------ lettering (Playfair Display ExtraBold outlines)
type Glyph = { w: number; c: [string, [number, number][]][] };
/** Solid letters, 1 unit = 1 em, centred. The outlines ship in glyphs.json, so nothing loads at render */
export function lettering(text: string, part: 'face' | 'edge' = 'face', gap = 0.07): THREE.BufferGeometry {
  return once(`time-text-${part}-${gap}-${text}`, () => {
    const path = new THREE.ShapePath();
    let x = 0;
    for (const ch of text) {
      const g = (glyphs as unknown as Record<string, Glyph>)[ch];
      if (!g) throw new Error(`time3d: no glyph for "${ch}"`);
      for (const [op, a] of g.c) {
        if (op === 'M') path.moveTo(x + a[0][0], a[0][1]);
        else if (op === 'L') path.lineTo(x + a[0][0], a[0][1]);
        else if (op === 'Q') for (let i = 0; i < a.length - 1; i++) {
          const last = i === a.length - 2, e = last ? a[i + 1] : [(a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2];
          path.quadraticCurveTo(x + a[i][0], a[i][1], x + e[0], e[1]);
        }
      }
      x += g.w + gap;
    }
    const [depth, thick, wide] = part === 'face' ? [0.10, 0.020, 0.010] : [0.05, 0.025, 0.060];
    const geo = new THREE.ExtrudeGeometry(path.toShapes(false), { depth, bevelEnabled: true, bevelThickness: thick, bevelSize: wide, bevelSegments: 2, curveSegments: 8 });
    geo.translate(-(x - gap) / 2, -0.354, part === 'face' ? 0 : -0.07);
    return geo;
  });
}
export interface LabelProps {
  text: string;
  camera: CameraState;
  /** Screen place, 0..1 from the lower left */
  at: [number, number];
  /** Distance in front of the lens */
  depth: number;
  size: number;
  show?: number;
  look?: Finish;
}
/** Lettering that stands in the scene and always faces the lens; the same size on screen wherever the camera goes */
export const Label: React.FC<LabelProps> = ({ text, camera, at, depth, size, show = 1, look = FINISH.ivory }) => {
  const { width, height } = useVideoConfig();
  if (show <= 0.02) return null;
  const eye = V(camera.position), fwd = V(camera.target).sub(eye).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
  const h = 2 * depth * Math.tan((camera.fov * Math.PI) / 360), w = (h * width) / height;
  const p = eye.addScaledVector(fwd, depth).addScaledVector(right, (at[0] - 0.5) * w).addScaledVector(up, (at[1] - 0.5) * h);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate())).multiply(quat([(1 - show) * -1.35, 0, 0]));
  const s = size * depth;
  const place_ = { position: T(p), quaternion: q, scale: [s, s * Math.min(1, 0.15 + show), s] as Vec3, cast: false };
  return (
    <>
      <Solid geo={lettering(text, 'edge')} look={FINISH.ink} {...place_} />
      <Solid geo={lettering(text)} look={look} {...place_} />
    </>
  );
};
