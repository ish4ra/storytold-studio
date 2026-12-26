import React from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { box, merge, mulberry, place, plate, rod } from '../cable3d/geometry';
import { coil, gear, lathe, once, patch } from './geometry';
import { CRIMSON, EMERALD, MAT } from './materials';
import { Inst, label, Lit, mat4, Part } from './parts';

const TAU = Math.PI * 2;
const M = 0.0235;
/** Wheels of one going train: pitch radii touch, so every pair is truly in mesh. `z` staggers the planes. */
const TRAIN = (() => {
  const teeth = [44, 30, 22];
  const rp = teeth.map((n) => (n * M) / 2);
  const p0: [number, number] = [0.06, -0.02];
  const dirs = [0.62, -0.95];
  const pos: [number, number][] = [p0];
  dirs.forEach((a, i) => {
    const d = rp[i] + rp[i + 1];
    pos.push([pos[i][0] + d * Math.cos(a), pos[i][1] + d * Math.sin(a)]);
  });
  return { teeth, rp, pos, dirs };
})();
/** Angle of wheel i for a drive angle of wheel 0, keeping teeth in gaps on every line of centres */
function trainAngles(drive: number): number[] {
  const out = [drive];
  TRAIN.dirs.forEach((a, i) => {
    const [n0, n1] = [TRAIN.teeth[i], TRAIN.teeth[i + 1]];
    out.push(-(n0 / n1) * (out[i] - a) + a + Math.PI + Math.PI / n1);
  });
  return out;
}
export const MODULE_Y = [1.36, 0, -1.36];
export const BAR_X = 1.36;

const G = {
  backing: () => once('tl-backing', () => new THREE.PlaneGeometry(9, 14)),
  caseBack: () => once('tl-back', () => box([2.5, 4.5, 0.1], [0, 0, -0.2], undefined, 0.04)),
  caseFrame: () => once('tl-frame', () => {
    const parts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      parts.push(box([0.13, 4.62, 0.74], [s * 1.2, 0, 0.1], undefined, 0.035));
      parts.push(box([2.52, 0.13, 0.74], [0, s * 2.25, 0.1], undefined, 0.035));
    }
    for (const y of [0.68, -0.68]) parts.push(box([2.3, 0.035, 0.34], [0, y, 0], undefined, 0.012));
    return merge(parts);
  }),
  lidTrim: () => once('tl-lid', () => {
    const parts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      parts.push(box([0.045, 4.4, 0.04], [s * 1.12, 0, 0.48], undefined, 0.012));
      parts.push(box([2.28, 0.045, 0.04], [0, s * 2.18, 0.48], undefined, 0.012));
    }
    return merge(parts);
  }),
  base: () => once('tl-base', () => plate([[-1.06, -0.6], [1.06, -0.6], [1.06, 0.6], [-1.06, 0.6]], 0.07, -0.1, 0.018)),
  wheels: () => once('tl-wheels', () => [
    gear({ teeth: 44, module: M, t: 0.05, bore: 0.035, spokes: 5 }),
    gear({ teeth: 30, module: M, t: 0.05, bore: 0.03, spokes: 5 }),
    gear({ teeth: 22, module: M, t: 0.05, bore: 0.025, spokes: 4 }),
  ]),
  under: () => once('tl-under', () => gear({ teeth: 52, module: 0.0165, t: 0.03, bore: 0.03, spokes: 6 })),
  escape: () => once('tl-escape', () => gear({ teeth: 15, module: 0.021, t: 0.026, bore: 0.02, spokes: 4, hooked: true, bevel: 0.003 })),
  arbor: () => once('tl-arbor', () => lathe([[0.045, -0.08], [0.045, 0.05], [0.03, 0.06], [0.03, 0.1], [0.012, 0.115], [0, 0.115]], 24)),
  jewel: () => once('tl-jewel', () => lathe([[0.034, 0], [0.034, 0.012], [0.02, 0.022], [0, 0.024]], 24)),
  chaton: () => once('tl-chaton', () => lathe([[0.062, 0], [0.062, 0.012], [0.052, 0.018], [0.036, 0.012], [0.034, 0]], 32)),
  /** Skeleton bridge: rounded bar with a jewel hole at both ends */
  bridge: (len: number) => once(`tl-bridge-${len.toFixed(3)}`, () => {
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.09, Math.PI / 2, (3 * Math.PI) / 2, false);
    s.bezierCurveTo(len * 0.35, -0.035, len * 0.65, -0.035, len, -0.09);
    s.absarc(len, 0, 0.09, -Math.PI / 2, Math.PI / 2, false);
    s.bezierCurveTo(len * 0.65, 0.035, len * 0.35, 0.035, 0, 0.09);
    for (const x of [0, len]) {
      const h = new THREE.Path();
      h.absarc(x, 0, 0.036, 0, TAU, true);
      s.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 20 });
    g.translate(0, 0, 0.09);
    return g;
  }),
  balance: () => once('tl-balance', () => {
    const parts = [lathe([[0.2, -0.018], [0.2, 0.018], [0.235, 0.018], [0.235, -0.018], [0.2, -0.018]], 72), box([0.42, 0.028, 0.02], [0, 0, 0], undefined, 0.006)];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      parts.push(rod([Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0], [Math.cos(a) * 0.262, Math.sin(a) * 0.262, 0], 0.013, 10));
    }
    return merge(parts);
  }),
  dialPlate: () => once('tl-dial', () => new THREE.CircleGeometry(0.36, 96)),
  dialRim: () => once('tl-dialrim', () => lathe([[0.4, -0.06], [0.4, 0.03], [0.385, 0.045], [0.365, 0.045], [0.355, 0.03], [0.355, 0.0]], 96)),
  hand: () => once('tl-hand', () => plate([[-0.012, -0.08], [0.012, -0.08], [0.017, 0.16], [0.0, 0.3], [-0.017, 0.16]], 0.012, 0, 0.002)),
  screw: () => once('tl-screw', () => {
    const g = lathe([[0.036, 0], [0.036, 0.016], [0.03, 0.022], [0, 0.022]], 24);
    return g;
  }),
  slot: () => once('tl-slot', () => box([0.055, 0.009, 0.004], [0, 0, 0.0225], undefined, 0.001)),
  lever: () => once('tl-lever', () => merge([box([0.5, 0.075, 0.05], [0.25, 0, 0], undefined, 0.018), lathe([[0.075, -0.03], [0.075, 0.045], [0.05, 0.055], [0, 0.055]], 28), place(lathe([[0.055, -0.03], [0.055, 0.045], [0.04, 0.055], [0, 0.055]], 28), [0.5, 0, 0])])),
  bar: () => once('tl-bar', () => {
    const parts = [box([0.24, 5.0, 0.22], [0, -0.32, 0.12], undefined, 0.035)];
    return merge(parts);
  }),
  barCollar: () => once('tl-collar', () => box([0.42, 0.24, 0.44], [0, 0, 0.1], undefined, 0.03)),
  notch: () => once('tl-notch', () => box([0.1, 0.16, 0.26], [0, 0, 0.12], undefined, 0.012)),
  linkage: () => once('tl-linkage', () => {
    const gap = 0.15;
    // Two jaws around the slot the blocking bar drops into, tied by a web behind it
    return merge([
      box([4.6, 0.52, 0.36], [-2.3 - gap, 0, 0.1], undefined, 0.05), box([4.6, 0.52, 0.36], [2.3 + gap, 0, 0.1], undefined, 0.05), box([0.6, 0.52, 0.08], [0, 0, -0.1], undefined, 0.02),
    ]);
  }),
  spring: () => once('tl-spring', () => coil(0.42, 0.045, 0.009, 10)),
  /** Archimedean hairspring */
  hair: () => once('tl-hair', () => {
    class Spiral extends THREE.Curve<THREE.Vector3> {
      constructor() { super(); }
      getPoint(u: number, out = new THREE.Vector3()) {
        const a = u * TAU * 5.5;
        const r = 0.03 + 0.11 * u;
        return out.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      }
    }
    return new THREE.TubeGeometry(new Spiral(), 260, 0.0032, 5, false);
  }),
  stripes: () => once('tl-stripes', () => patch((u, v) => [-1.03 + 2.06 * u, -0.57 + 1.14 * v, -0.062], 1, 1, (u, v) => [u, v])),
};

/** Perlage: overlapping machine-turned spots, as on a real movement plate */
const perlage = () =>
  label('perlage', 1024, 512, (c) => {
    c.fillStyle = '#b98a36';
    c.fillRect(0, 0, 1024, 512);
    const rnd = mulberry(4);
    for (let y = -16; y < 540; y += 26)
      for (let x = -16 + ((y / 26) % 2 ? 13 : 0); x < 1050; x += 26) {
        const g = c.createRadialGradient(x, y, 1, x, y, 20);
        const k = rnd() * 0.12;
        g.addColorStop(0, `rgba(255,226,150,${0.42 + k})`);
        g.addColorStop(0.75, `rgba(196,146,58,${0.5 + k})`);
        g.addColorStop(0.93, 'rgba(255,236,180,0.75)');
        g.addColorStop(1, 'rgba(120,82,20,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, 20, 0, TAU);
        c.fill();
      }
  });
const hourDial = () =>
  label('hours', 768, 768, (c) => {
    c.fillStyle = '#f4f7fa';
    c.fillRect(0, 0, 768, 768);
    c.translate(384, 384);
    c.fillStyle = c.strokeStyle = '#10161c';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 72; i++) {
      c.save();
      c.rotate((i / 72) * TAU);
      c.lineWidth = i % 6 ? 4 : 9;
      c.beginPath();
      c.moveTo(0, -366);
      c.lineTo(0, i % 6 ? -334 : -314);
      c.stroke();
      if (i % 12 === 0) {
        c.font = '700 82px Inter, Helvetica, Arial, sans-serif';
        c.fillText(String(i * 2), 0, -252);
      }
      c.restore();
    }
    c.font = '600 40px Inter, Helvetica, Arial, sans-serif';
    c.fillText('HOURS', 0, 130);
  });

const Movement: React.FC<{ y: number; drive: number; beat: number; hand: number; phase: number }> = ({ y, drive, beat, hand, phase }) => {
  const plateMat = once('tl-platemat', () => new THREE.MeshPhysicalMaterial({ map: perlage(), metalness: 1, roughness: 0.3 }));
  const dialMat = once('tl-dialmat', () => new THREE.MeshPhysicalMaterial({ map: hourDial(), metalness: 0, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 }));
  const angles = trainAngles(drive);
  const esc: [number, number] = [-0.3, 0.32];
  const bal: [number, number] = [0.72, -0.32];
  const dial: [number, number] = [-0.64, -0.12];
  const wheels = G.wheels();
  const jewels: Vec3[] = [...TRAIN.pos.map((p): Vec3 => [p[0], p[1], 0.13]), [bal[0], bal[1], 0.15], [esc[0], esc[1], 0.13]];
  const bridge = (a: [number, number], b: [number, number], dz = 0) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return <Part geo={G.bridge(len)} mat={MAT.satin()} pos={[a[0], a[1], dz]} rot={[0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]} />;
  };
  return (
    <group position={[0, y, 0]}>
      <Part geo={G.base()} mat={MAT.brass()} />
      <mesh geometry={G.stripes()} material={plateMat} receiveShadow />
      <Part geo={G.under()} mat={MAT.brassBright()} pos={[esc[0] + 0.02, esc[1] - 0.05, -0.03]} rot={[0, 0, -drive * 0.8]} />
      {wheels.map((g, i) => (
        <React.Fragment key={i}>
          <Part geo={g} mat={i === 1 ? MAT.bolt() : MAT.brassBright()} pos={[TRAIN.pos[i][0], TRAIN.pos[i][1], 0.03]} rot={[0, 0, angles[i]]} />
          <Part geo={G.arbor()} mat={MAT.chrome()} pos={[TRAIN.pos[i][0], TRAIN.pos[i][1], 0]} />
        </React.Fragment>
      ))}
      <Part geo={G.escape()} mat={MAT.bolt()} pos={[esc[0], esc[1], 0.075]} rot={[0, 0, beat]} />
      <group position={[bal[0], bal[1], 0.09]} rotation={[0, 0, phase]}>
        <Part geo={G.balance()} mat={MAT.brassBright()} />
        <Part geo={G.hair()} mat={MAT.blued()} pos={[0, 0, 0.028]} shadow={false} />
      </group>
      {bridge(TRAIN.pos[0], TRAIN.pos[1])}
      {bridge(TRAIN.pos[2], bal, 0.02)}
      <Inst geo={G.chaton()} mat={MAT.brassBright()} at={jewels.map((p) => mat4(p))} />
      <Inst geo={G.jewel()} mat={MAT.ruby()} at={jewels.map((p) => mat4([p[0], p[1], p[2] + 0.004]))} />
      {[[-0.97, 0.5], [0.97, 0.5], [-0.97, -0.5], [0.97, -0.5], [0.42, -0.5], [-0.05, 0.5]].map(([x, yy], i) => (
        <group key={i} position={[x, yy, -0.06]} rotation={[0, 0, i * 1.1 + 0.4]}>
          <Part geo={G.screw()} mat={MAT.blued()} scale={1.25} />
          <Part geo={G.slot()} mat={MAT.black()} scale={1.25} shadow={false} />
        </group>
      ))}
      <group position={[dial[0], dial[1], 0.09]}>
        <Part geo={G.dialRim()} mat={MAT.chrome()} />
        <mesh geometry={G.dialPlate()} material={dialMat} position={[0, 0, 0.01]} receiveShadow />
        <Part geo={G.hand()} mat={MAT.blued()} pos={[0, 0, 0.034]} rot={[0, 0, -hand]} />
        <Part geo={G.screw()} mat={MAT.brassBright()} pos={[0, 0, 0.038]} />
      </group>
    </group>
  );
};

export interface TimeLockState {
  /** Drive angle of the great wheels */
  drive: number;
  /** Escape wheel angle and balance swing */
  beat: number;
  swing: number;
  /** Hours left on the dials, 0..144 */
  hours: number;
  /** Bolt linkage pressing against the blocking bar */
  press: number;
  alarm: number;
  /** Emerald "holding" light on the bar */
  hold?: number;
}

/** Three independent movements in one armoured case, each able to lift the bar that blocks the bolt linkage */
export const TimeLock: React.FC<{ state: TimeLockState }> = ({ state: s }) => (
  <group>
    <mesh geometry={G.backing()} material={MAT.cavity()} position={[0, 0, -0.42]} receiveShadow />
    <Part geo={G.caseBack()} mat={MAT.dark()} />
    <Part geo={G.caseFrame()} mat={MAT.bolt()} />
    <Part geo={G.lidTrim()} mat={MAT.chrome()} />
    {MODULE_Y.map((y, i) => (
      <Movement key={y} y={y} drive={s.drive * (i === 1 ? -1 : 1) + i * 0.4} beat={s.beat + i} hand={((s.hours - i * 0.5) / 144) * TAU} phase={s.swing * (i === 1 ? -1 : 1)} />
    ))}
    {/* Release levers reach through the case to the blocking bar */}
    {MODULE_Y.map((y) => (
      <group key={y}>
        <Part geo={G.lever()} mat={MAT.brass()} pos={[0.94, y + 0.08, 0.27]} rot={[0, 0, -0.1]} />
        <Part geo={G.notch()} mat={MAT.dark()} pos={[BAR_X, y + 0.03, 0.06]} />
        <Part geo={G.spring()} mat={MAT.bolt()} pos={[BAR_X + 0.03, y + 0.2, 0.28]} rot={[0, 0, Math.PI / 2]} />
      </group>
    ))}
    <Part geo={G.bar()} mat={MAT.bolt()} pos={[BAR_X, 0, 0]} />
    {[2.0, 0.68, -0.68, -2.0].map((y) => (
      <Part key={y} geo={G.barCollar()} mat={MAT.dark()} pos={[BAR_X, y, -0.05]} />
    ))}
    <Lit geo={once('tl-lamp', () => box([0.09, 0.42, 0.012], [0, 0, 0], undefined, 0.004))} color={s.alarm > 0.05 ? CRIMSON : EMERALD} gain={s.alarm > 0.05 ? 0.5 + 3.4 * s.alarm : 0.3 + 1.6 * (s.hold ?? 0)} pos={[BAR_X, -2.36, 0.235]} />
    {/* Bolt linkage below the case */}
    <group position={[BAR_X + 0.028 * s.press, -2.72, 0]}>
      <Part geo={G.linkage()} mat={MAT.chrome()} />
      <Inst geo={G.screw()} mat={MAT.brass()} at={[-3.2, -2.4, -1.6, -0.6, 0.6, 1.4].map((x) => mat4([x, 0, 0.28], [0, 0, 0], 2.6))} />
    </group>
  </group>
);
