import React, { useMemo } from 'react';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp } from '../brain3d/Brain3DStage';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { once } from '../vault3d/geometry';
import { MAT } from './materials';

/**
 * The May 21, 1946 assembly, 1 unit = 2.25 in, so the 9 in beryllium shells and the 3.5 in core keep their true proportion.
 * y is up and the split plane is y = 0. The screwdriver comes in along +z; the upper shell hinges on the rim at z = -R.
 */
export const DIM = { R: 2, core: 0.78, cavity: 0.83, bench: -2.85, bladeW: 0.38, reach: 0.55, driver: 5.1 } as const;
const TAU = Math.PI * 2;
const deg = Math.PI / 180;
/** Kept part of the shells in the cutaway, as an angle range around y measured from +z */
const CUT = { from: -14 * deg, len: 258 * deg };

export interface DriverPose { tip: Vec3; pitch: number; yaw?: number; roll?: number }
export interface CoreState {
  /** Opening angle of the upper shell, hinged at the back rim */
  tilt: number;
  /** Extra placement of the upper shell once it has left the rim */
  upper?: { pos: Vec3; rot: Vec3 };
  driver?: DriverPose;
  /** Only the lower shell and the core */
  noUpper?: boolean;
  cutaway?: boolean;
  hideStand?: boolean;
}

/** Where the blade wedges: it crosses the lower rim at z = R and its top edge carries the upper shell. `slide` pulls it straight out. */
export function wedge(pitch: number, slide = 0, roll = 0): { driver: DriverPose; tilt: number } {
  const z = DIM.R - DIM.reach, y = DIM.reach * Math.tan(pitch) + 0.1;
  const half = (DIM.bladeW / 2) * Math.cos(roll) + 0.035 * Math.abs(Math.sin(roll));
  const tip: Vec3 = [0, y - slide * Math.sin(pitch), z + slide * Math.cos(pitch)];
  return { driver: { tip, pitch, roll }, tilt: Math.atan((y + half * Math.cos(pitch)) / (DIM.R + z + half * Math.sin(pitch))) };
}

/** Section of one half shell, pole to rim to dish, as (radius, height). `hole` adds the thumb hole at the pole. */
function profile(hole: boolean): THREE.Vector2[][] {
  const { R, cavity } = DIM, v = (r: number, y: number) => new THREE.Vector2(r, y);
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) =>
    Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return v(cx + r * Math.cos(a), cy + r * Math.sin(a)); });
  const h = 0.30, lip = 0.05, yh = Math.sqrt(R * R - (h + lip) ** 2);
  const top = hole
    ? [v(0, yh - 0.62), v(h * 0.75, yh - 0.62), ...arc(h * 0.75, yh - 0.62 + h * 0.25, h * 0.25, -Math.PI / 2, 0, 4), v(h, yh - lip), ...arc(h + lip, yh - lip, lip, Math.PI, Math.PI / 2, 5)]
    : [v(0, R)];
  const c = 0.045, a0 = Math.atan2(hole ? yh : R, hole ? h + lip : 0), dome = arc(0, 0, R, a0, c / R + 0.012, 64);
  return [[...top, ...dome], [...arc(R - c, c, c, 0, -Math.PI / 2, 5), ...[1, 2, 3, 4, 5, 6].map((i) => v(R - c - ((R - c - cavity - c) * i) / 6, 0)), v(cavity, c)], arc(0, 0, cavity, Math.asin(c / cavity), Math.PI / 2, 40)];
}
const lathe = (pts: THREE.Vector2[], cut: boolean) => new THREE.LatheGeometry(pts, cut ? 110 : 160, cut ? CUT.from : 0, cut ? CUT.len : TAU);

interface ShellGeo { dome: THREE.BufferGeometry; rim: THREE.BufferGeometry; dish: THREE.BufferGeometry; face?: THREE.BufferGeometry }
const shellGeo = (hole: boolean, cut: boolean): ShellGeo =>
  once(`demon-shell-${hole}-${cut}`, () => {
    const [a, b, c] = profile(hole);
    return { dome: lathe(a, cut), rim: lathe(b, cut), dish: lathe(c, cut), face: cut ? new THREE.ShapeGeometry(new THREE.Shape([...a, ...b, ...c])) : undefined };
  });

const M: React.FC<{ geo: THREE.BufferGeometry; mat: THREE.Material; pos?: Vec3; rot?: Vec3; shadow?: boolean }> = ({ geo, mat, pos, rot, shadow = true }) => (
  <mesh geometry={geo} material={mat} position={pos} rotation={rot} castShadow={shadow} receiveShadow />
);
const Shell: React.FC<{ hole: boolean; cut: boolean }> = ({ hole, cut }) => {
  const g = shellGeo(hole, cut);
  return (
    <>
      <M geo={g.dome} mat={MAT.shell()} />
      <M geo={g.rim} mat={MAT.rim()} />
      <M geo={g.dish} mat={MAT.cavity()} />
      {/* The section is drawn in (radius, height); turning x onto the cut direction puts it in place */}
      {g.face ? [CUT.from, CUT.from + CUT.len].map((a) => <M key={a} geo={g.face as THREE.BufferGeometry} mat={MAT.section()} rot={[0, a - Math.PI / 2, 0]} />) : null}
    </>
  );
};

/** Flathead screwdriver, tip at the origin, running out along +z; the blade is `bladeW` tall along y */
const driverGeo = () =>
  once('demon-driver', () => {
    const along = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
    const W = DIM.bladeW / 2;
    // Blade: flat and square at the tip, flaring, then necking into the round shank
    const ease = (x: number) => x * x * (3 - 2 * x);
    const sec: [number, number, number, number][] = [[0, W, 0.030, 0]];
    for (let i = 1; i <= 36; i++) {
      const z = (i / 36) * 1.3, a = ease(Math.min(1, z / 0.95)), b = ease(THREE.MathUtils.clamp((z - 0.34) / 0.96, 0, 1));
      sec.push([z, lerp(lerp(W, W * 1.04, Math.min(1, z / 0.3)), 0.115, b), lerp(0.031, 0.115, a), ease(THREE.MathUtils.clamp((z - 0.55) / 0.75, 0, 1))]);
    }
    const n = 64, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    sec.forEach(([z, hy, hx, round]) => {
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), k = Math.max(Math.abs(c), Math.abs(s));
        pos.push(hx * (c * round + (c / k) * (1 - round)), hy * (s * round + (s / k) * (1 - round)), z);
        uv.push(i / n, z);
      }
    });
    for (let j = 0; j < sec.length - 1; j++) for (let i = 0; i < n; i++) { const p = j * (n + 1) + i, q = p + n + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    const first = pos.length / 3;
    pos.push(0, 0, 0);
    uv.push(0.5, 0);
    for (let i = 0; i < n; i++) idx.push(first, i + 1, i);
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    blade.setIndex(idx);
    const flat = toCreasedNormals(blade, 0.55);
    const shank = along(new THREE.CylinderGeometry(0.115, 0.115, 1.6, 48).translate(0, 1.3 + 0.8, 0));
    const turned = (pts: [number, number][]) => along(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 64));
    const ferrule = turned([[0.115, 2.80], [0.20, 2.80], [0.225, 2.83], [0.225, 3.02], [0.245, 3.05], [0.245, 3.16], [0.2, 3.18]]);
    // Fluted wooden handle
    const grip: [number, number][] = [[0.0, 3.12], [0.24, 3.12], [0.27, 3.18], [0.25, 3.32], [0.255, 3.42], [0.33, 3.62], [0.36, 3.95], [0.365, 4.35], [0.35, 4.72], [0.31, 4.93], [0.22, 5.05], [0.0, 5.1]];
    const curve = new THREE.SplineCurve(grip.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(70).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
    const handle = new THREE.LatheGeometry(curve, 96), hp = handle.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), a = Math.atan2(z, x);
      const k = THREE.MathUtils.smoothstep(y, 3.5, 3.72) * (1 - THREE.MathUtils.smoothstep(y, 4.66, 4.88));
      const s = 1 - 0.13 * k * Math.pow(0.5 + 0.5 * Math.cos(a * 8), 3);
      hp.setXYZ(i, x * s, y, z * s);
    }
    handle.computeVertexNormals();
    return { blade: flat, shank, ferrule, handle: along(handle) };
  });
export const Screwdriver: React.FC<DriverPose> = ({ tip, pitch, yaw = 0, roll = 0 }) => {
  const g = driverGeo();
  return (
    <group position={tip} rotation={[0, yaw, 0]}>
      <group rotation={[pitch, 0, 0]}>
        <group rotation={[0, 0, roll]}>
          <M geo={g.blade} mat={MAT.blade()} />
          <M geo={g.shank} mat={MAT.blade()} />
          <M geo={g.ferrule} mat={MAT.ferrule()} />
          <M geo={g.handle} mat={MAT.wood()} />
        </group>
      </group>
    </group>
  );
};

const coreGeo = () =>
  once('demon-core', () => ({
    ball: new THREE.SphereGeometry(DIM.core, 160, 100),
    seam: new THREE.TorusGeometry(DIM.core - 0.002, 0.008, 12, 160).rotateX(Math.PI / 2),
  }));
const standGeo = () =>
  once('demon-stand', () => {
    const B = DIM.bench, v = (r: number, y: number) => new THREE.Vector2(r, y);
    return new THREE.LatheGeometry([v(1.02, -1.74), v(1.16, -1.58), v(1.26, -1.57), v(1.33, -1.66), v(1.30, -1.85), v(1.24, -2.5), v(1.36, -2.62), v(1.72, -2.68), v(1.78, -2.74), v(1.78, B)], 128);
  });

export const CoreModel: React.FC<{ state: CoreState }> = ({ state: s }) => {
  const cut = Boolean(s.cutaway);
  const upper = s.upper ?? { pos: [0, 0, 0] as Vec3, rot: [0, 0, 0] as Vec3 };
  const core = coreGeo();
  return (
    <group>
      {/* Lower shell: the same part, upside down. Mirroring keeps the cutaway sector under the upper one. */}
      <group scale={[1, -1, 1]}>
        <Shell hole={false} cut={cut} />
      </group>
      {s.hideStand ? null : <M geo={standGeo()} mat={MAT.stand()} />}
      <M geo={core.ball} mat={MAT.core()} />
      <M geo={core.seam} mat={MAT.seam()} shadow={false} />
      {s.noUpper ? null : <group position={upper.pos}>
        <group position={[0, 0, -DIM.R]} rotation={[-s.tilt, 0, 0]}>
          <group position={[0, 0, DIM.R]} rotation={upper.rot}>
            <Shell hole cut={cut} />
          </group>
        </group>
      </group>}
      {s.driver ? <Screwdriver {...s.driver} /> : null}
    </group>
  );
};

/** Steel-topped concrete bench with two instruments and a pipe run behind it; `bare` leaves the wall empty for cover type */
export const Bench: React.FC<{ bare?: boolean }> = ({ bare = false }) => {
  const g = useMemo(
    () => once('demon-bench', () => {
      const top = new THREE.BoxGeometry(26, 0.3, 11), uv = top.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * 2);
      return {
        top, body: new THREE.BoxGeometry(25.4, 5, 10.4), box: new THREE.BoxGeometry(1, 1, 1), pipe: new THREE.CylinderGeometry(0.22, 0.22, 40, 24).rotateZ(Math.PI / 2),
        dial: new THREE.CylinderGeometry(0.42, 0.42, 0.06, 40).rotateX(Math.PI / 2), ring: new THREE.TorusGeometry(0.45, 0.05, 12, 48),
      };
    }),
    []
  );
  const lit = useMemo(() => once('demon-dial', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#FDE68A').multiplyScalar(1.5), toneMapped: false })), []);
  const B = DIM.bench, back = -5;
  const box = (p: Vec3, size: Vec3, mat = MAT.paint()) => <mesh geometry={g.box} material={mat} position={p} scale={size} castShadow receiveShadow />;
  return (
    <group>
      <M geo={g.top} mat={MAT.bench()} pos={[0, B - 0.15, 0]} />
      <M geo={g.body} mat={MAT.concrete()} pos={[0, B - 2.8, 0]} />
      {bare ? null : [-3.4, 3.7].map((x, i) => (
        <group key={x} position={[x, B, back + 1.3]} rotation={[0, i ? -0.22 : 0.25, 0]}>
          {box([0, 1.25, 0], [2.7, 2.5, 1.4])}
          {[-0.62, 0.62].map((dx) => (
            <group key={dx} position={[dx, 1.65, 0.72]}>
              <mesh geometry={g.dial} material={lit} />
              <M geo={g.ring} mat={MAT.rim()} shadow={false} />
            </group>
          ))}
          {[-0.8, -0.27, 0.27, 0.8].map((dx) => <mesh key={dx} geometry={g.dial} material={MAT.stand()} position={[dx, 0.62, 0.74]} scale={[0.36, 0.36, 2]} />)}
        </group>
      ))}
      {bare ? null : <M geo={g.pipe} mat={MAT.stand()} pos={[0, 6.6, back - 2.5]} shadow={false} />}
      {bare ? null : <M geo={g.pipe} mat={MAT.ferrule()} pos={[0, 7.4, back - 2.7]} shadow={false} />}
    </group>
  );
};
