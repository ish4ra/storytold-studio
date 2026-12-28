import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { Prim } from './DogsStage';
import type { Strand } from './dogSdf';
import { ribbons } from './dogSdf';
import { DOT_FRAG, DOT_VERT, RIBBON_FRAG, RIBBON_VERT } from './shaders';

/** Writes one sprite: position, linear colour, world size */
export type Put = (p: Vec3, r: number, g: number, b: number, size: number) => void;
/** `n` light sprites whose places are recomputed every frame as a pure function of time */
export const Dots: React.FC<{ n: number; each: (i: number, put: Put) => void; order?: number; hidden?: boolean }> = ({ n, each, order, hidden = true }) => {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    return g;
  }, [n]);
  const p = geo.getAttribute('position') as THREE.BufferAttribute, c = geo.getAttribute('aCol') as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    c.setXYZW(i, 0, 0, 0, 0);
    each(i, (q, r, g, b, s) => {
      p.setXYZ(i, q[0], q[1], q[2]);
      c.setXYZW(i, r, g, b, s);
    });
  }
  p.needsUpdate = true;
  c.needsUpdate = true;
  return <Prim points geo={geo} vert={DOT_VERT} frag={DOT_FRAG} blend="add" order={order} hidden={hidden} />;
};

export interface LinesProps {
  strands: Strand[];
  gain: number;
  width?: number;
  core?: number;
  age?: number;
  span?: number;
  flow?: number;
  /** 0..1 how far along the light has travelled */
  head?: number;
  /** 0..1 how much of the ribbon has fractured away */
  cut?: number;
  cold?: number;
  /** 1 = fade out behind the caption band */
  foot?: number;
  hidden?: boolean;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number;
}
export const Lines: React.FC<LinesProps> = ({ strands, gain, width = 0.004, core = 0.8, age = 0, span = 1, flow = 0.5, head = 1.2, cut = 0, cold = 0, foot = 0, hidden = true, ...place }) => {
  const geo = useMemo(() => ribbons(strands), [strands]);
  if (gain <= 0.001) return null;
  return (
    <Prim geo={geo} vert={RIBBON_VERT} frag={RIBBON_FRAG} blend="add" double hidden={hidden} {...place}
      u={{ uWidth: width, uAge: age, uSpan: span, uCore: core, uFlow: flow, uCold: cold, uHead: head, uCut: cut, uGain: gain, uMirror: 0, uBrow: 0, uNeck: -9, uFoot: foot }} />
  );
};

/** Boxes with an id per box, for the matte architectural model */
export function boxes(list: { a: Vec3; b: Vec3; id?: number; roof?: number }[]): THREE.BufferGeometry {
  const parts = list.map(({ a, b, roof = 0 }) => {
    const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]).toNonIndexed();
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    if (roof) {
      // Pinch the top face to a ridge
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > b[1] - 1e-4) p.setXYZ(i, (a[0] + b[0]) / 2, b[1], p.getZ(i));
      g.computeVertexNormals();
    }
    return g;
  });
  const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), id = new Float32Array(count);
  let o = 0;
  parts.forEach((g, k) => {
    const n = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array as Float32Array, o * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, o * 3);
    uv.set(g.getAttribute('uv').array as Float32Array, o * 2);
    id.fill(list[k].id ?? k, o, o + n);
    o += n;
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aId', new THREE.BufferAttribute(id, 1));
  return out;
}

/** Point on an open Catmull-Rom path, k in 0..1 */
export const along = (curve: THREE.CatmullRomCurve3, k: number): Vec3 => {
  const p = curve.getPoint(Math.min(1, Math.max(0, k)));
  return [p.x, p.y, p.z];
};
