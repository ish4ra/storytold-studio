import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { hash } from '../dogs3d/moves';
import { blob } from './blob';
import type { BlobSpec } from './blob';
import { V } from './cells';
import glyphs from './glyphs.json';
import { AMBER, ARC_FRAG, ARC_VERT, CELL_FRAG, CELL_VERT, FILTER_FRAG, CORAL, CRIMSON, DOT_FRAG, DOT_VERT, GOLD, PEARL } from './shaders';
import { useStage } from './SynapseStage';

type RGB = readonly [number, number, number];
export interface Look {
  base: RGB;
  alt?: RGB;
  deep: RGB;
  glow?: RGB;
  gloss?: number;
  rough?: number;
  /** 0 = flesh, 1 = clear jelly */
  clear?: number;
  alpha?: number;
}
export const LOOKS = {
  neuron: { base: CORAL, alt: [0.98, 0.33, 0.30], deep: [0.85, 0.035, 0.10], glow: GOLD, rough: 0.035 },
  astrocyte: { base: AMBER, deep: [0.85, 0.13, 0.0], glow: [1.0, 0.50, 0.05], clear: 1, alpha: 0.60, gloss: 1.15, rough: 0.02 },
  watcher: { base: PEARL, deep: [0.30, 0.36, 0.52], glow: [1.0, 0.1, 0.12], gloss: 1.1, rough: 0.02 },
  hunter: { base: CRIMSON, deep: [0.45, 0.0, 0.03], glow: [1.0, 0.05, 0.06], gloss: 1.25, rough: 0.05 },
  debris: { base: [0.27, 0.29, 0.32], deep: [0.08, 0.09, 0.12], gloss: 0.25, rough: 0.10 },
  morsel: { base: [1.0, 0.34, 0.20], deep: [0.95, 0.10, 0.06], glow: GOLD, gloss: 0.8, rough: 0.08 },
} satisfies Record<string, Look>;
const mixRgb = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const mixLook = (a: Look, b: Look, k: number): Look => ({
  base: mixRgb(a.base, b.base, k), alt: mixRgb(a.alt ?? a.base, b.alt ?? b.base, k), deep: mixRgb(a.deep, b.deep, k), glow: mixRgb(a.glow ?? GOLD, b.glow ?? GOLD, k),
  gloss: (a.gloss ?? 1) * (1 - k) + (b.gloss ?? 1) * k, rough: (a.rough ?? 0) * (1 - k) + (b.rough ?? 0) * k,
});

export interface CellProps {
  geo: THREE.BufferGeometry;
  look: Look;
  /** Electric pulses: [place along the branch, width, strength] */
  pulses?: [number, number, number][];
  flow?: Vec3;
  /** Self light 0..1 */
  glow?: number;
  /** Losing its colour */
  dim?: number;
  vein?: number;
  fade?: number;
  core?: { at: Vec3; r: number };
  spot?: { at: Vec3; k: number };
  position?: Vec3;
  rotation?: Vec3;
  quaternion?: THREE.Quaternion;
  scale?: number;
  order?: number;
  /** Many copies: one matrix each */
  copies?: THREE.Matrix4[];
}
const EMPTY: [number, number, number][] = [];
/** One living thing. Clear cells draw their depth first, so only their front skin shows and what they hold stays visible */
export const Cell: React.FC<CellProps> = ({ geo, look, pulses = EMPTY, flow = [0, 0, 0], glow = 0, dim = 0, vein = 0, fade = 1, core, spot, position = [0, 0, 0], rotation, quaternion, scale = 1, order, copies }) => {
  const { world } = useStage();
  const see = (look.alpha ?? 1) < 1 || fade < 1, count = copies?.length ?? 0, tinted = (look.clear ?? 0) > 0;
  const rig = useMemo(() => {
    const v3 = () => ({ value: new THREE.Vector3() }), n = () => ({ value: 0 });
    const uniforms: Record<string, THREE.IUniform> = {
      ...world, uBase: v3(), uAlt: v3(), uDeep: v3(), uGlowC: v3(), uFlow: v3(), uCoreC: { value: new THREE.Vector3(0.60, 0.085, 0.004) }, uPulse: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 0)) },
      uCore: { value: new THREE.Vector4() }, uSpot: { value: new THREE.Vector4() }, uAlpha: n(), uClear: n(), uGloss: n(), uRough: n(), uGlow: n(), uDim: n(), uFade: n(), uVein: n(),
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: CELL_VERT, fragmentShader: CELL_FRAG, uniforms, transparent: see, depthFunc: THREE.LessEqualDepth });
    const make = (m: THREE.Material) => (count ? new THREE.InstancedMesh(geo, m, count) : new THREE.Mesh(geo, m));
    const skin = make(mat), group = new THREE.Group(), parts: THREE.Mesh[] = [skin];
    if (see) {
      const pre = make(new THREE.ShaderMaterial({ vertexShader: CELL_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', colorWrite: false }));
      // Transparent flag keeps the depth pass in the same sorted queue, right before its own skin
      (pre.material as THREE.ShaderMaterial).transparent = true;
      parts.unshift(pre);
      if (tinted) parts.splice(1, 0, make(new THREE.ShaderMaterial({ vertexShader: CELL_VERT, fragmentShader: FILTER_FRAG, uniforms: { ...uniforms, uTintC: { value: new THREE.Vector3(1.0, 0.36, 0.05) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor })));
    }
    parts.forEach((p) => {
      p.frustumCulled = false;
      group.add(p);
    });
    return { group, parts, uniforms };
  }, [world, see, tinted, count, geo]);
  useEffect(() => () => rig.parts.forEach((p) => {
    (p.material as THREE.Material).dispose();
    if (p instanceof THREE.InstancedMesh) p.dispose();
  }), [rig]);
  const base = order ?? (see ? 6 : 0), u = rig.uniforms;
  rig.parts.forEach((p, i) => {
    p.renderOrder = base + i * 0.1;
    copies?.forEach((m, j) => (p as THREE.InstancedMesh).setMatrixAt(j, m));
    if (copies) (p as THREE.InstancedMesh).instanceMatrix.needsUpdate = true;
  });
  u.uBase.value.set(...look.base);
  u.uAlt.value.set(...(look.alt ?? look.base));
  u.uDeep.value.set(...look.deep);
  u.uGlowC.value.set(...(look.glow ?? GOLD));
  u.uFlow.value.set(...flow);
  u.uAlpha.value = look.alpha ?? 1;
  u.uClear.value = look.clear ?? 0;
  u.uGloss.value = look.gloss ?? 1;
  u.uRough.value = look.rough ?? 0;
  u.uGlow.value = glow;
  u.uDim.value = dim;
  u.uFade.value = fade;
  u.uVein.value = vein;
  (u.uPulse.value as THREE.Vector4[]).forEach((p, i) => (pulses[i] ? p.set(pulses[i][0], pulses[i][1], pulses[i][2], 0) : p.set(0, 1, 0, 0)));
  if (core) u.uCore.value.set(...core.at, core.r);
  else u.uCore.value.set(0, 0, 99, 0.001);
  if (spot) u.uSpot.value.set(...spot.at, spot.k);
  else u.uSpot.value.set(0, 0, 0, 0);
  rig.group.position.set(...position);
  if (quaternion) rig.group.quaternion.copy(quaternion);
  else rig.group.rotation.set(...(rotation ?? [0, 0, 0]));
  rig.group.scale.setScalar(scale);
  return <primitive object={rig.group} />;
};

/** Tissue whose shape changes: meshed again whenever `pose` changes, reused while it holds still */
export const Tissue: React.FC<Omit<CellProps, 'geo'> & { pose: string; shape: () => BlobSpec }> = ({ pose, shape, ...rest }) => {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => blob(shape()), [pose]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <Cell geo={geo} {...rest} />;
};

/** Writes one sprite: place, linear colour, strength, world size, cover (1 hides what is behind, 0 only adds light) */
export type Put = (p: Vec3, c: RGB, k: number, size: number, cover?: number) => void;
export const Sprites: React.FC<{ n: number; each: (i: number, put: Put) => void; order?: number; through?: boolean }> = ({ n, each, order = 10, through = false }) => {
  const { world } = useStage();
  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('aShape', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms: { ...world }, transparent: true, depthWrite: false, depthTest: !through, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    o.frustumCulled = false;
    return o;
  }, [n, world, through]);
  useEffect(() => () => {
    obj.geometry.dispose();
    (obj.material as THREE.Material).dispose();
  }, [obj]);
  obj.renderOrder = order;
  const [p, c, s] = ['position', 'aCol', 'aShape'].map((k) => obj.geometry.getAttribute(k) as THREE.BufferAttribute);
  for (let i = 0; i < n; i++) {
    c.setXYZW(i, 0, 0, 0, 0);
    s.setXY(i, 0, 0);
    each(i, (q, col, k, size, cover = 0.8) => {
      p.setXYZ(i, ...q);
      c.setXYZW(i, col[0], col[1], col[2], k);
      s.setXY(i, size, cover);
    });
  }
  p.needsUpdate = c.needsUpdate = s.needsUpdate = true;
  return <primitive object={obj} />;
};

/** Lightning between two membranes. A new bolt every other frame, seeded by time */
export const Arcs: React.FC<{ from: Vec3; to: Vec3; n: number; power: number; spread?: number; width?: number; seed?: number; order?: number }> = ({ from, to, n, power, spread = 0.12, width = 0.036, seed = 0, order = 9 }) => {
  const { world, time } = useStage();
  const S = 14, step = Math.floor(time * 15 + 1e-4);
  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry(), v = n * (S + 1) * 2, idx: number[] = [];
    for (const [k, s] of [['position', 3], ['aDir', 3], ['aInfo', 3]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v * s), s));
    for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) {
      const o = (i * (S + 1) + j) * 2;
      idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    }
    g.setIndex(idx);
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: ARC_VERT, fragmentShader: ARC_FRAG, uniforms: { ...world, uWidth: { value: width } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    o.frustumCulled = false;
    return o;
  }, [n, world, width]);
  useEffect(() => () => {
    obj.geometry.dispose();
    (obj.material as THREE.Material).dispose();
  }, [obj]);
  obj.renderOrder = order;
  obj.visible = power > 0.01;
  const A = V(from), B = V(to), u = B.clone().sub(A), e1 = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 0, 1)).normalize(), e2 = new THREE.Vector3(0, 0, 1);
  const [p, d, f] = ['position', 'aDir', 'aInfo'].map((k) => obj.geometry.getAttribute(k) as THREE.BufferAttribute);
  for (let i = 0; i < n; i++) {
    const h = (k: number) => hash(i * 31 + step * 7 + seed * 101, k) - 0.5, on = power * (hash(i + step * 3, seed + 9) < 0.35 + 0.55 * power ? 0.55 + 0.45 * hash(i, step) : 0);
    const pts = Array.from({ length: S + 1 }, (_, j) => {
      const x = j / S, w = Math.sin(Math.PI * x);
      return A.clone().addScaledVector(u, x)
        .addScaledVector(e1, spread * (h(1) * 1.5 + 1.2 * w * h(2)) + 0.045 * w * h(j + 10) * 2)
        .addScaledVector(e2, spread * (h(3) * 1.2 + 1.2 * w * h(4)) + 0.045 * w * h(j + 40) * 2 + 0.03);
    });
    pts.forEach((q, j) => {
      const t = pts[Math.min(S, j + 1)].clone().sub(pts[Math.max(0, j - 1)]).normalize();
      for (const s of [0, 1]) {
        const o = (i * (S + 1) + j) * 2 + s;
        p.setXYZ(o, q.x, q.y, q.z);
        d.setXYZ(o, t.x, t.y, t.z);
        f.setXYZ(o, s * 2 - 1, j / S, on);
      }
    });
  }
  p.needsUpdate = d.needsUpdate = f.needsUpdate = true;
  return <primitive object={obj} />;
};

// ------------------------------------------------------------------ sculpted lettering (Oswald Bold outlines)
type Glyph = { w: number; c: [string, [number, number][]][] };
const letters = new Map<string, THREE.BufferGeometry>();
const BEVEL = { face: [0.13, 0.022, 0.014], edge: [0.06, 0.03, 0.055] } as const;
/** Solid bevelled letters (`edge` is the dark slab behind them), 1 unit = 1 em, centred. The outline font ships in glyphs.json, so nothing loads at render */
export function lettering(text: string, part: keyof typeof BEVEL = 'face'): THREE.BufferGeometry {
  const hit = letters.get(part + text), [depth, thick, wide] = BEVEL[part];
  if (hit) return hit;
  const path = new THREE.ShapePath();
  let x = 0;
  for (const ch of text) {
    const g = (glyphs as unknown as Record<string, Glyph>)[ch];
    if (!g) throw new Error(`sleepeat3d: no glyph for "${ch}"`);
    for (const [op, a] of g.c) {
      if (op === 'M') path.moveTo(x + a[0][0], a[0][1]);
      else if (op === 'L') path.lineTo(x + a[0][0], a[0][1]);
      // TrueType curves: several control points with implied on-curve points between them
      else if (op === 'Q') for (let i = 0; i < a.length - 1; i++) {
        const last = i === a.length - 2, e = last ? a[i + 1] : [(a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2];
        path.quadraticCurveTo(x + a[i][0], a[i][1], x + e[0], e[1]);
      }
    }
    x += g.w + 0.035;
  }
  const geo = new THREE.ExtrudeGeometry(path.toShapes(false), { depth, bevelEnabled: true, bevelThickness: thick, bevelSize: wide, bevelSegments: 3, curveSegments: 8 });
  geo.translate(-x / 2, -0.4, -0.06);
  geo.setAttribute('aData', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3), 3));
  letters.set(part + text, geo);
  return geo;
}
