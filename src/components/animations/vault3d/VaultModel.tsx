import React from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { box, merge, place, plate, rod } from '../cable3d/geometry';
import {
  annulus, BOLT_ANGLES, boltInner, cableEnds, capScrew, coil, DIM, gear, handWheel, lathe, lockBolt, once, paneBracket, RELOCK_ANGLES, socketRing, twistDrill,
} from './geometry';
import { CRIMSON, MAT } from './materials';
import { braid, GlassPane, GlassPose, Halo, Inst, label, Lit, mat4, Part, useGeo } from './parts';

export interface VaultState {
  /** 0 = bolts withdrawn, 1 = thrown on dead centre */
  bolts: number;
  /** Hand wheel rotation in radians */
  wheel?: number;
  /** Door offset along its axis before it is seated */
  doorZ?: number;
  /** Relocker travel per perimeter bolt, 0..1 */
  relock?: [number, number, number, number];
  /** Crimson lamps on the fired relockers */
  alarm?: number;
  /** Seconds since each trigger cable let go; 0 = taut */
  slack?: number;
  /** Tension hum on the cables, world units */
  hum?: number;
  /** Cable emphasis light, 0..1 */
  cableGlow?: number;
  glass?: GlassPose;
  /** Drill point along z (glass back face is about 0.80); undefined = no drill */
  drillZ?: number;
  drillSpin?: number;
  drillHeat?: number;
  /** 'inner' = boltwork seen from the vault, 'outer' = street side with the hand wheel, 'closed' = armour plate fitted */
  face: 'inner' | 'outer' | 'closed';
  dial?: number;
  /** Lateral kick of the whole door */
  kick?: Vec3;
}

const TAU = Math.PI * 2;
const polar = (r: number, a: number, z: number): Vec3 => [r * Math.cos(a), r * Math.sin(a), z];
const along = (r: number, a: number, z = 0) => mat4(polar(r, a, z), [0, 0, a]);

const G = {
  frame: () => once('frame', () => socketRing(DIM.frameIn, DIM.frameOut, 1.0, [...BOLT_ANGLES.map((a) => ({ a, r: DIM.boltR + 0.02 })), ...RELOCK_ANGLES.map((a) => ({ a, r: DIM.relockR + 0.02 }))], DIM.socketEnd)),
  frameInlay: () => once('frameInlay', () => merge([lathe([[4.1, -0.3], [4.1, 0.012], [4.19, 0.012], [4.19, -0.3]], 200)])),
  composite: () => once('composite', () => annulus(4.19, 5.0, -0.004, 200)),
  wall: () => once('wall', () => {
    const s = new THREE.Shape();
    s.moveTo(-9, -13); s.lineTo(9, -13); s.lineTo(9, 13); s.lineTo(-9, 13); s.closePath();
    const h = new THREE.Path();
    h.absarc(0, 0, 5.05, 0, TAU, true);
    s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 120 });
    g.translate(0, 0, -0.3);
    return g;
  }),
  door: () => once('door', () => socketRing(DIM.doorIn, DIM.doorOut, 0.9, [...BOLT_ANGLES.map((a) => ({ a, r: DIM.boltR + 0.015 })), ...RELOCK_ANGLES.map((a) => ({ a, r: DIM.relockR + 0.015 }))], null)),
  floor: () => once('floor', () => merge([annulus(0.24, 2.42, DIM.floor, 200), lathe([[0.24, DIM.floor - 0.35], [0.2, DIM.floor - 0.35], [0.2, DIM.floor - 0.03], [0.24, DIM.floor]], 64)])),
  floorRings: () => once('floorRings', () => merge([1.36, 2.3].map((r) => lathe([[r - 0.02, DIM.floor], [r - 0.012, DIM.floor + 0.02], [r + 0.012, DIM.floor + 0.02], [r + 0.02, DIM.floor]], 160)))),
  guide: () => once('guide', () => merge([box([0.2, 0.56, 0.34], [0, 0, -0.32], undefined, 0.03), box([0.2, 0.1, 0.5], [0, 0.29, -0.1], undefined, 0.03), box([0.2, 0.1, 0.5], [0, -0.29, -0.1], undefined, 0.03)])),
  bolt: () => once('bolt', () => lockBolt(DIM.boltR, DIM.boltL, 0.24)),
  link: () => once('link', () => {
    const s = new THREE.Shape();
    const [L, w] = [DIM.link, 0.085];
    s.absarc(0, 0, w * 1.25, Math.PI / 2, (3 * Math.PI) / 2, false);
    s.lineTo(L * 0.3, -w * 0.62); s.lineTo(L * 0.7, -w * 0.62);
    s.absarc(L, 0, w * 1.25, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(L * 0.7, w * 0.62); s.lineTo(L * 0.3, w * 0.62);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 20 });
    g.translate(0, 0, 0.12);
    return g;
  }),
  pin: () => once('pin', () => lathe([[0.05, -0.12], [0.05, 0.2], [0.075, 0.205], [0.075, 0.235], [0.06, 0.25], [0.022, 0.25], [0.018, 0.235], [0, 0.235]], 24)),
  cam: () => once('cam', () => {
    const g = gear({ teeth: 84, module: 0.0274, t: 0.15, bore: 0.66, bevel: 0.01 });
    return g;
  }),
  camTrim: () => once('camTrim', () => lathe([[0.68, 0.07], [0.68, 0.1], [0.7, 0.112], [0.79, 0.112], [0.81, 0.1], [0.81, 0.07]], 144)),
  pinion: () => once('pinion', () => gear({ teeth: 20, module: 0.0274, t: 0.17, bore: 0.05, spokes: 5, bevel: 0.01 })),
  pinionCap: () => once('pinionCap', () => lathe([[0.1, 0.08], [0.1, 0.12], [0.085, 0.14], [0.04, 0.15], [0, 0.152]], 28)),
  relockBolt: () => once('relockBolt', () => lockBolt(DIM.relockR, DIM.relockL, 0.12)),
  relockBand: () => once('relockBand', () => place(lathe([[DIM.relockR + 0.003, 0], [DIM.relockR + 0.012, 0.008], [DIM.relockR + 0.012, 0.072], [DIM.relockR + 0.003, 0.08]], 48), [0, 0, 0], [0, Math.PI / 2, 0])),
  housing: () => once('housing', () => merge([
    box([0.09, 0.52, 0.52], [1.5, 0, -0.2], undefined, 0.02),
    box([0.96, 0.07, 0.4], [1.92, 0.25, -0.33], undefined, 0.02), box([0.96, 0.07, 0.4], [1.92, -0.25, -0.33], undefined, 0.02),
    box([0.96, 0.52, 0.07], [1.92, 0, -0.5], undefined, 0.02),
    rod([1.42, 0, 0], [2.05, 0, 0], 0.05, 20),
  ])),
  sear: () => once('sear', () => merge([box([0.09, 0.3, 0.1], [0, 0, 0.2], undefined, 0.02), box([0.07, 0.07, 0.26], [0, 0, 0.32], undefined, 0.02), rod([0, -0.07, 0.45], [0, 0.07, 0.45], 0.05, 18)])),
  clamp: () => once('clamp', () => merge([box([0.2, 0.17, 0.15], [0, 0, 0], undefined, 0.025), rod([0.08, 0, 0], [0.17, 0, 0], 0.045, 18, 0.032), rod([-0.03, 0, 0.06], [-0.03, 0, 0.095], 0.034, 6)])),
  bracket: () => once('bracket', paneBracket),
  screw: () => once('screw', () => capScrew(0.055)),
  wheel: () => once('wheel', () => handWheel(0.98)),
  spindle: () => once('spindle', () => lathe([[0.62, -0.4], [0.62, 0.06], [0.58, 0.1], [0.3, 0.1], [0.3, 0.16], [0.24, 0.2], [0.15, 0.2], [0.15, 0.86], [0.2, 0.9]], 96)),
  armour: () => once('armour', () => merge([annulus(0.32, 2.3, 0.42, 200), lathe([[2.3, 0.42], [2.36, 0.36], [2.36, 0.02], [2.2, 0.02]], 200), lathe([[0.32, 0.42], [0.3, 0.4], [0.3, 0.05]], 96)])),
  armourTrim: () => once('armourTrim', () => merge([lathe([[1.4, 0.42], [1.405, 0.432], [1.425, 0.432], [1.43, 0.42]], 200), lathe([[0.4, 0.42], [0.4, 0.47], [0.37, 0.5], [0.3, 0.5], [0.3, 0.42]], 120)])),
  dialRing: () => once('dialRing', () => lathe([[0.4, 0], [0.4, 0.05], [0.385, 0.068], [0.335, 0.068], [0.33, 0.06], [0.33, 0.02]], 96)),
  dialKnob: () => once('dialKnob', () => {
    const parts = [lathe([[0.17, 0.05], [0.17, 0.09], [0.15, 0.1], [0.15, 0.25], [0.135, 0.27], [0, 0.275]], 64)];
    for (let i = 0; i < 36; i++) parts.push(rod(polar(0.15, (i / 36) * TAU, 0.105), polar(0.15, (i / 36) * TAU, 0.25), 0.0095, 6));
    return merge(parts);
  }),
  dialFace: () => once('dialFace', () => new THREE.RingGeometry(0.15, 0.325, 96)),
  drill: () => once('drill', () => twistDrill(0.105, 2.6)),
  hotTip: () => once('hotTip', () => twistDrill(0.108, 0.3)),
  bore: () => once('bore', () => lathe([[0.2, DIM.floor - 0.02], [0.205, DIM.floor + 0.012], [0.245, DIM.floor + 0.012], [0.26, DIM.floor]], 64)),
};

const dialTexture = () =>
  label('dial', 1024, 1024, (c) => {
    c.fillStyle = '#0d1217';
    c.fillRect(0, 0, 1024, 1024);
    c.translate(512, 512);
    c.strokeStyle = c.fillStyle = '#f1f5f9';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 100; i++) {
      c.save();
      c.rotate((i / 100) * TAU);
      c.lineWidth = i % 5 ? 3.5 : 7;
      c.beginPath();
      c.moveTo(0, -500);
      c.lineTo(0, i % 10 === 0 ? -430 : i % 5 ? -468 : -450);
      c.stroke();
      if (i % 10 === 0) {
        c.font = '700 74px Inter, Helvetica, Arial, sans-serif';
        c.fillText(String(i), 0, -380);
      }
      c.restore();
    }
  });

const Dial: React.FC<{ pos: Vec3; turn: number }> = ({ pos, turn }) => {
  const mat = once('dialMat', () => new THREE.MeshPhysicalMaterial({ map: dialTexture(), roughness: 0.32, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }));
  return (
    <group position={pos}>
      <Part geo={G.dialRing()} mat={MAT.chrome()} />
      <group rotation={[0, 0, turn]}>
        <mesh geometry={G.dialFace()} material={mat} position={[0, 0, 0.05]} receiveShadow />
        <Part geo={G.dialKnob()} mat={MAT.bolt()} />
      </group>
      <Lit geo={once('dialMark', () => plate([[-0.022, 0.05], [0.022, 0.05], [0, 0]], 0.012, 0, 0.002))} color={CRIMSON} gain={1.6} pos={[0, 0.335, 0.078]} />
    </group>
  );
};

/** One trigger cable: dead straight while the glass holds, whipping back to its sear once it lets go */
const Cable: React.FC<{ i: number; slack: number; hum: number; glow: number }> = ({ i, slack, hum, glow }) => {
  const [a, b] = cableEnds(i);
  const key = Math.round(slack * 240);
  const wob = Math.round(hum * 2e4);
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const D = A.clone().sub(B);
  const L = D.length();
  const ang = RELOCK_ANGLES[i];
  const side = new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0);
  const out = new THREE.Vector3(0, 0, 1);
  const e = Math.min(1, slack * 3.2);
  const decay = Math.exp(-slack * 1.7);
  const pt = (u: number): Vec3 => {
    // u = 0 at the sear, 1 at the glass clamp
    const p = B.clone().addScaledVector(D, u);
    if (slack > 0) {
      const s = u * L;
      const fold = e * (0.72 - 0.30 * decay);
      const curl = s * (1 + 2.0 * fold * u) * 1.5 * fold;
      const flip = i % 2 ? 1 : -1;
      const wave = Math.sin(slack * 17 + i * 1.7 - u * 5) * 0.22 * decay * u * e;
      p.copy(B)
        .addScaledVector(D.clone().normalize(), s * Math.cos(curl) * (1 - 0.18 * e))
        .addScaledVector(side, flip * (s * Math.sin(curl) * 0.75 + wave))
        .addScaledVector(out, e * u * (0.32 + 0.35 * Math.sin(slack * 11 + i) * decay) - 0.12 * e * u * u);
    } else if (wob) p.addScaledVector(side, (wob / 2e4) * Math.sin(u * Math.PI));
    return [p.x, p.y, p.z];
  };
  const geo = useGeo(() => braid(pt, 0.04, L * 15, slack > 0 ? 44 : 60), [i, key, wob]);
  const end = new THREE.Vector3(...pt(1));
  const before = new THREE.Vector3(...pt(0.95));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), slack > 0 ? before.sub(end).normalize() : new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0));
  return (
    <>
      <Part geo={geo} mat={MAT.bolt()} />
      {glow > 0.01
        ? [0.15, 0.32, 0.5, 0.68, 0.85].map((u) => <Halo key={u} pos={pt(u)} size={0.24} color="#34f5b0" gain={0.5 * glow} />)
        : null}
      <group position={end} quaternion={q}>
        <Part geo={G.clamp()} mat={MAT.brass()} />
      </group>
    </>
  );
};

const Relocker: React.FC<{ i: number; travel: number; alarm: number; fired: number; covered: boolean }> = ({ i, travel, alarm, fired, covered }) => {
  const a = RELOCK_ANGLES[i];
  const x = DIM.relockIn + DIM.relockStroke * travel;
  const len = Math.round((x - 1.545) * 80) / 80;
  const spring = once(`coil-${len}`, () => coil(len, 0.125, 0.021, 9));
  const lift = Math.min(1, fired * 7);
  return (
    <group rotation={[0, 0, a]}>
      <Part geo={G.housing()} mat={MAT.dark()} />
      <Part geo={spring} mat={MAT.brassBright()} pos={[1.545, 0, 0]} />
      <Part geo={G.relockBolt()} mat={MAT.bolt()} pos={[x, 0, 0]} />
      {[0.36, 0.72].map((o) => (
        <Lit key={o} geo={G.relockBand()} color={CRIMSON} gain={0.42 + 4.2 * alarm} pos={[x + o, 0, 0]} />
      ))}
      {covered ? null : <Part geo={G.sear()} mat={MAT.brass()} pos={[2.2, 0, 0.32 * lift]} rot={[0, -0.7 * lift, 0]} />}
      <Halo pos={[3.05 + 0.3 * travel, 0, 0.22]} size={1.0} color={CRIMSON} gain={0.9 * alarm} />
    </group>
  );
};

export const VaultModel: React.FC<{ state: VaultState }> = ({ state: s }) => {
  const cam = -(1 - s.bolts) * DIM.throwAngle;
  const ri = boltInner(cam);
  const relock = s.relock ?? [0, 0, 0, 0];
  const alarm = s.alarm ?? 0;
  const inner = s.face === 'inner';
  const closed = s.face === 'closed';
  const pins = BOLT_ANGLES.map((a) => polar(DIM.pinR, a + cam, 0));
  return (
    <group>
      {/* Armoured frame */}
      <Part geo={G.frame()} mat={MAT.cutFace()} />
      <Part geo={G.frameInlay()} mat={MAT.brass()} />
      <Part geo={G.composite()} mat={MAT.composite()} />
      <Part geo={G.wall()} mat={MAT.dark()} />
      <Inst geo={G.screw()} mat={MAT.bolt()} at={Array.from({ length: 32 }, (_, i) => mat4(polar(5.32, ((i + 0.5) / 32) * TAU, 0.25), [0, 0, i], 1.7))} />
      <Inst geo={G.screw()} mat={MAT.bolt()} at={Array.from({ length: 24 }, (_, i) => mat4(polar(3.93, ((i + 0.5) / 24) * TAU + TAU / 48, 0), [0, 0, i]))} />

      <group position={[s.kick?.[0] ?? 0, s.kick?.[1] ?? 0, (s.doorZ ?? 0) + (s.kick?.[2] ?? 0)]}>
        <Part geo={G.door()} mat={MAT.brushed()} />
        <Part geo={G.floor()} mat={MAT.cavity()} />
        <Part geo={G.floorRings()} mat={MAT.brass()} />

        {/* Boltwork: every bolt is a true slider crank off the central cam gear */}
        <Inst geo={G.bolt()} mat={MAT.bolt()} at={BOLT_ANGLES.map((a) => along(ri, a))} />
        {closed ? null : (
          <>
            <Inst geo={G.guide()} mat={MAT.dark()} at={BOLT_ANGLES.map((a) => along(2.3, a))} />
            <Inst
              geo={G.link()}
              mat={MAT.satin()}
              at={BOLT_ANGLES.map((a, i) => {
                const [px, py] = pins[i];
                const [bx, by] = [(ri + 0.12) * Math.cos(a), (ri + 0.12) * Math.sin(a)];
                const l = Math.hypot(bx - px, by - py);
                return mat4([px, py, 0], [0, 0, Math.atan2(by - py, bx - px)], [l / DIM.link, 1, 1]);
              })}
            />
            <Inst geo={G.pin()} mat={MAT.brass()} at={[...pins.map((p) => mat4(p)), ...BOLT_ANGLES.map((a) => mat4(polar(ri + 0.12, a, 0)))]} />
            <group rotation={[0, 0, cam]}>
              <Part geo={G.cam()} mat={MAT.brushed()} />
              <Part geo={G.camTrim()} mat={MAT.brass()} />
              <Inst geo={G.screw()} mat={MAT.blued()} at={Array.from({ length: 12 }, (_, i) => mat4(polar(0.745, (i / 12) * TAU, 0.112), [0, 0, 0], 0.5))} />
            </group>
            {[30, 120, 210, 300].map((d) => {
              const a = (d * Math.PI) / 180;
              // Pinion teeth fall into the cam gear's gaps on the line of centres
              const turn = -cam * (84 / 20) + a * (1 + 84 / 20) + Math.PI + Math.PI / 20;
              return (
                <group key={d} position={polar((104 * 0.0274) / 2, a, 0)}>
                  <Part geo={G.pinion()} mat={MAT.brass()} rot={[0, 0, turn]} />
                  <Part geo={G.pinionCap()} mat={MAT.bolt()} />
                </group>
              );
            })}
          </>
        )}
        {RELOCK_ANGLES.map((a, i) => (
          <Relocker key={a} i={i} travel={relock[i]} alarm={alarm * Math.min(1, relock[i] * 3)} fired={s.slack ?? 0} covered={closed} />
        ))}

        {/* Vault side: the glass trap */}
        {inner ? (
          <>
            <Part geo={G.bracket()} mat={MAT.bolt()} />
            {RELOCK_ANGLES.map((a, i) => (
              <Cable key={a} i={i} slack={s.slack ?? 0} hum={s.hum ?? 0} glow={s.cableGlow ?? 0} />
            ))}
            {s.glass ? <GlassPane pose={s.glass} /> : null}
          </>
        ) : null}

        {/* Street side: spindle, hand wheel, armour and dials */}
        {!inner ? (
          <>
            {closed ? null : <Part geo={G.spindle()} mat={MAT.brushed()} />}
            <group position={[0, 0, closed ? 0.98 : 1.0]} rotation={[0, 0, s.wheel ?? 0]}>
              <Part geo={G.wheel()} mat={MAT.chrome()} />
            </group>
          </>
        ) : null}
        {closed ? (
          <>
            <Part geo={once('spindleClosed', () => lathe([[0.3, 0.4], [0.3, 0.52], [0.24, 0.56], [0.15, 0.56], [0.15, 0.9]], 72))} mat={MAT.bolt()} />
            <Part geo={G.armour()} mat={MAT.brushed()} />
            <Part geo={G.armourTrim()} mat={MAT.brass()} />
            <Inst geo={G.screw()} mat={MAT.bolt()} at={Array.from({ length: 24 }, (_, i) => mat4(polar(2.18, ((i + 0.5) / 24) * TAU, 0.42), [0, 0, i], 1.1))} />
            <Dial pos={[-0.52, 1.72, 0.42]} turn={s.dial ?? 0} />
            <Dial pos={[0.52, 1.72, 0.42]} turn={0.9 - (s.dial ?? 0) * 0.55} />
          </>
        ) : null}
      </group>

      {/* The drill comes through the door from the street side */}
      {s.drillZ !== undefined ? (
        <group>
          {s.drillZ > DIM.floor ? (
            <>
              <Lit geo={G.bore()} color="#ff5a10" gain={2.2 * (s.drillHeat ?? 1)} />
              <Halo pos={[0, 0, DIM.floor + 0.03]} size={0.6} color="#ff6a14" gain={0.6 * (s.drillHeat ?? 1)} />
            </>
          ) : null}
        <group position={[0, 0, s.drillZ]}>
          <group rotation={[0, 0, s.drillSpin ?? 0]}>
            <Part geo={G.drill()} mat={MAT.bolt()} />
            <Lit geo={G.hotTip()} color="#ff5a10" gain={3.4 * (s.drillHeat ?? 1)} pos={[0, 0, 0.002]} />
          </group>
          <Halo pos={[0, 0, 0]} size={0.55} color="#ff7a1c" gain={1.5 * (s.drillHeat ?? 1)} />
          <pointLight color="#ff7a24" intensity={5 * (s.drillHeat ?? 1)} distance={3.2} decay={2} position={[0, 0, 0.12]} />
        </group>
        </group>
      ) : null}
      {alarm > 0.01 ? <pointLight color={CRIMSON} intensity={7 * alarm} distance={7} decay={1.8} position={[0, 0, 1.9]} /> : null}
    </group>
  );
};
