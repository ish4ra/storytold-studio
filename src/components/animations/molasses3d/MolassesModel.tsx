/**
 * StoryTold molasses3d: parametric 1919 North End diorama (1 unit = 10 ft).
 *
 * One plain `MolassesState` poses everything, so all six scenes and both thumbnails share the same
 * tank, street, elevated railway and flood. Damage is physically coupled to the flood: every building
 * and railway column reacts only once the molasses front has actually reached it.
 */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, easeOutCubic, range } from '../brain3d/Brain3DStage';
import { clapboardTexture, dripTexture, facadeTexture, hash, settsTexture, soilTexture } from './textures';

// ---------------------------------------------------------------------------
// Real-world layout (Purity Distilling tank, 529 Commercial Street)
// ---------------------------------------------------------------------------
/** 50 ft tall, 90 ft across, seven riveted steel courses */
export const TANK = { x: 0, z: -1, r: 4.5, h: 5, courses: 7, panels: 24 };
export const BASE = { x0: -15, x1: 15, z0: -10, z1: 14, depth: 1.6 };
export const WHARF_Z = -6.2;
export const HARBOR_Y = -0.35;
export const STREET = { z0: 3.9, z1: 8.3 };
/** Atlantic Avenue elevated railway along Commercial Street, deck about 22 ft up */
export const EL = { z: 6.1, y: 2.2, spacing: 2.5, gauge: 0.42 };
export const FIREHOUSE = { x: -9, z: -2.2, w: 2.6, d: 2.4 };
export const HOUSES: Array<{ x: number; z: number; w: number; d: number; h: number; yaw: number }> = [
  { x: 7.9, z: -0.8, w: 2.1, d: 1.9, h: 1.7, yaw: 0.08 },
  { x: 10.9, z: -3.4, w: 1.8, d: 1.7, h: 1.5, yaw: -0.12 },
];

export const MOLASSES_DARK = '#1f0b03';
export const MOLASSES_AMBER = '#8a4410';
export const BRASS = '#D9A441';
export const CHARCOAL = '#0D0A07';

const PAINT_BLUE = new THREE.Color('#58718a');
const PAINT_BROWN = new THREE.Color('#5a2c19');

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
export interface FloodState {
  /** Radius of the wave front from the tank centre */
  front: number;
  /** Crest height of the travelling wall (2.5 = 25 ft) */
  crest: number;
  /** e-folding length of the crest behind the front */
  tail: number;
  /** Depth of the syrup sheet left behind the wave */
  sheet: number;
  /** Level of the molasses still inside the ruptured tank */
  inner: number;
  /** Surface ripple amplitude */
  ripple: number;
  /** 0 = flowing, 1 = cold and thick: ripples freeze, surface turns dark and matte */
  thick: number;
}

export interface FigureSpec {
  x: number;
  z: number;
  /** Height in units (0.58 = a 5 ft 9 in adult) */
  h?: number;
  yaw?: number;
  /** Carrying a bucket (kids collecting the drips) */
  bucket?: boolean;
  /** How deep the figure stands in molasses, 0..1 of its height */
  sink?: number;
  lean?: number;
}

export interface MolassesState {
  t: number;
  /** Height (world y) up to which the tank has been repainted brown */
  paintY?: number;
  /** 0..1 how far the drip streaks have run down the courses */
  leaks?: number;
  /** 0..1 strength of the streaks (fades as brown paint hides them) */
  leakContrast?: number;
  /** 0..1 section cut sliding from the street side to the tank's centre */
  cutaway?: number;
  /** 0..1 molasses fill level inside the intact tank */
  fill?: number;
  /** 0..1 opacity of the 6 inch acceptance test water layer */
  testWater?: number;
  /** Seconds since the first rivet on the street-side seam let go (null = intact) */
  rivetAge?: number | null;
  /** Seconds since the plates began to peel open (null = intact) */
  burstAge?: number | null;
  flood?: FloodState | null;
  /** Elevated train position along x (null = no train) */
  trainX?: number | null;
  figures?: FigureSpec[];
  /** Section-cut molasses level indicator for the 6 inch test (shows water instead of syrup) */
  sceneTint?: number;
}

// ---------------------------------------------------------------------------
// Flood field
// ---------------------------------------------------------------------------
const smooth = THREE.MathUtils.smoothstep;
const RUPTURE_DIR: [number, number] = [0.22, 0.975];

export function groundY(_x: number, z: number): number {
  return z < WHARF_Z ? HARBOR_Y : 0;
}

/** Height of molasses above the ground at (x, z). Pure function of the flood state. */
export function floodHeight(x: number, z: number, f: FloodState, t: number): number {
  const dx = x - TANK.x;
  const dz = z - TANK.z;
  const r = Math.hypot(dx, dz);
  const inv = 1 / Math.max(r, 1e-4);
  const theta = Math.atan2(dx, dz);
  const align = Math.max(0, (dx * RUPTURE_DIR[0] + dz * RUPTURE_DIR[1]) * inv);
  const lobe = 1 + 0.055 * Math.sin(theta * 5 + 0.4) + 0.03 * Math.cos(theta * 9 - 0.8);
  // The wall leads on the street side, where the seam opened
  const front = f.front * (0.76 + 0.24 * align) * lobe;
  const s = front - r;
  let outer = 0;
  if (s > 0) {
    const gain = 0.48 + 0.52 * align;
    const crest = f.crest * gain * Math.exp(-s / f.tail) * smooth(s, 0, 0.72);
    const sheet = f.sheet * smooth(s, 0, 1.35) * (0.75 + 0.25 * gain);
    const flow = t * (1 - f.thick);
    const rip =
      f.ripple *
      (1 - 0.85 * f.thick) *
      (Math.sin(r * 2.8 - flow * 4.2 + Math.sin(theta * 4) * 1.1) * 0.55 +
        Math.sin(dx * 2.1 + dz * 1.6 - flow * 2.6) * 0.3 +
        Math.sin(dx * 4.7 - dz * 3.9 + flow * 1.3) * 0.15) *
      smooth(s, 0.35, 1.5);
    outer = Math.max(0, crest + sheet + rip);
  }
  const blend = smooth(r, TANK.r - 1.4, TANK.r + 1.1);
  return THREE.MathUtils.lerp(f.inner, outer, blend);
}

// ---------------------------------------------------------------------------
// Shared materials
// ---------------------------------------------------------------------------
function useDispose<T extends { dispose: () => void }>(v: T): T {
  useEffect(() => () => v.dispose(), [v]);
  return v;
}

/** Steel shell with a height-masked paint job (local y is the height on the course) */
function makeShellMaterial(): THREE.MeshStandardMaterial & { userData: { paintY: { value: number } } } {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.55, roughness: 0.5, side: THREE.DoubleSide });
  const paintY = { value: -1 };
  mat.userData.paintY = paintY;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaintY = paintY;
    shader.uniforms.uBlue = { value: PAINT_BLUE };
    shader.uniforms.uBrown = { value: PAINT_BROWN };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalY;\nuniform float uPaintY;\nuniform vec3 uBlue;\nuniform vec3 uBrown;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float painted = 1.0 - smoothstep(uPaintY - 0.05, uPaintY + 0.05, vLocalY);
        float edge = exp(-pow((vLocalY - uPaintY) / 0.05, 2.0)) * step(0.0, uPaintY) * step(uPaintY, 4.99);
        diffuseColor.rgb *= mix(uBlue, uBrown, painted) * (1.0 + 0.6 * edge);`
      );
  };
  mat.customProgramCacheKey = () => 'molasses-shell';
  return mat as THREE.MeshStandardMaterial & { userData: { paintY: { value: number } } };
}

// ---------------------------------------------------------------------------
// Diorama block: yard, street, wharf and harbor section
// ---------------------------------------------------------------------------
const Ground: React.FC = () => {
  const yard = useMemo(() => {
    const m = settsTexture('yard');
    return { map: m.map.clone(), bumpMap: m.bumpMap.clone() };
  }, []);
  const street = useMemo(() => {
    const m = settsTexture('street');
    return { map: m.map.clone(), bumpMap: m.bumpMap.clone() };
  }, []);
  useMemo(() => {
    for (const t of [yard.map, yard.bumpMap]) {
      t.repeat.set(10, 3.4);
      t.needsUpdate = true;
    }
    for (const t of [street.map, street.bumpMap]) {
      t.repeat.set(12, 1.8);
      t.needsUpdate = true;
    }
  }, [yard, street]);
  const soil = soilTexture();
  const landD = BASE.z1 - WHARF_Z;
  const landW = BASE.x1 - BASE.x0;
  const cx = (BASE.x0 + BASE.x1) / 2;

  return (
    <group>
      {/* Land block with cut soil faces */}
      <mesh position={[cx, -BASE.depth / 2 - 0.001, (BASE.z1 + WHARF_Z) / 2]} receiveShadow castShadow>
        <boxGeometry args={[landW, BASE.depth, landD]} />
        <meshStandardMaterial map={soil.map} bumpMap={soil.bumpMap} bumpScale={0.6} roughness={0.95} color="#b8a898" />
      </mesh>
      {/* Tank yard */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.001, (WHARF_Z + STREET.z0) / 2]} receiveShadow>
        <planeGeometry args={[landW, STREET.z0 - WHARF_Z]} />
        <meshStandardMaterial map={yard.map} bumpMap={yard.bumpMap} bumpScale={0.5} roughness={0.88} />
      </mesh>
      {/* Commercial Street */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.002, (STREET.z0 + STREET.z1) / 2]} receiveShadow>
        <planeGeometry args={[landW, STREET.z1 - STREET.z0]} />
        <meshStandardMaterial map={street.map} bumpMap={street.bumpMap} bumpScale={0.6} roughness={0.78} />
      </mesh>
      {/* Trolley rails */}
      {[-0.55, 0.55].map((o) =>
        [-0.07, 0.07].map((g) => (
          <mesh key={`${o}${g}`} position={[cx, 0.012, EL.z + o + g]} receiveShadow>
            <boxGeometry args={[landW, 0.012, 0.018]} />
            <meshStandardMaterial color="#8d8a86" metalness={0.9} roughness={0.3} />
          </mesh>
        ))
      )}
      {/* Sidewalk in front of the row houses */}
      <mesh position={[cx, 0.03, STREET.z1 + 0.45]} receiveShadow castShadow>
        <boxGeometry args={[landW, 0.06, 0.9]} />
        <meshStandardMaterial color="#8c857b" roughness={0.9} />
      </mesh>
      {/* Timber bulkhead along the wharf */}
      <mesh position={[cx, -0.6, WHARF_Z - 0.06]} castShadow receiveShadow>
        <boxGeometry args={[landW, 1.2, 0.14]} />
        <meshStandardMaterial color="#3b2a1d" roughness={0.92} />
      </mesh>
      {Array.from({ length: 24 }, (_, i) => (
        <mesh key={i} position={[BASE.x0 + 0.6 + i * 1.25, -0.75, WHARF_Z - 0.25]} castShadow>
          <cylinderGeometry args={[0.09, 0.1, 1.7, 10]} />
          <meshStandardMaterial color="#2c2118" roughness={0.95} />
        </mesh>
      ))}
      {/* Harbor bed and water section */}
      <mesh position={[cx, -BASE.depth + 0.2, (BASE.z0 + WHARF_Z) / 2]} receiveShadow>
        <boxGeometry args={[landW, 0.4, WHARF_Z - BASE.z0]} />
        <meshStandardMaterial color="#2b2620" roughness={1} />
      </mesh>
      <mesh position={[cx, (HARBOR_Y + (-BASE.depth + 0.4)) / 2, (BASE.z0 + WHARF_Z) / 2]}>
        <boxGeometry args={[landW - 0.02, HARBOR_Y + BASE.depth - 0.4, WHARF_Z - BASE.z0 - 0.02]} />
        <meshStandardMaterial color="#173c4a" roughness={0.12} metalness={0.2} transparent opacity={0.78} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------------------
// Flanking brick buildings on the far sides of Commercial Street (center kept open as cutaway)
// ---------------------------------------------------------------------------
const FLANKS: Array<{ x: number; w: number; h: number; d: number; seed: number }> = [
  { x: -12.8, w: 3.8, h: 3.2, d: 3.6, seed: 0 },
  { x: 12.8, w: 3.8, h: 3.0, d: 3.6, seed: 2 },
];

const Row: React.FC = () => {
  const roofMat = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ color: '#26211d', roughness: 0.92 }), []));
  const buildings = useMemo(
    () =>
      FLANKS.map((f) => {
        const tex = facadeTexture(f.seed);
        const map = tex.map.clone();
        map.repeat.set(f.w / 4, f.h / 4);
        map.needsUpdate = true;
        const sideMat = new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
        return { ...f, map, sideMat, mats: [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat] };
      }),
    [roofMat]
  );
  useEffect(() => () => buildings.forEach((b) => (b.map.dispose(), b.sideMat.dispose())), [buildings]);
  return (
    <group>
      {buildings.map((b, i) => (
        <group key={i} position={[b.x, 0, STREET.z1 + 0.9 + b.d / 2]}>
          <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow material={b.mats}>
            <boxGeometry args={[b.w, b.h, b.d]} />
          </mesh>
          {/* Parapet cornice */}
          <mesh position={[0, b.h + 0.08, 0]} castShadow>
            <boxGeometry args={[b.w + 0.14, 0.16, b.d + 0.14]} />
            <meshStandardMaterial color="#3a2c24" roughness={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// ---------------------------------------------------------------------------
// Engine 31 firehouse (knocked off its foundation, upper floor collapsing)
// ---------------------------------------------------------------------------
function hitProgress(front: number | undefined, dist: number, span = 1.6): number {
  if (front === undefined) return 0;
  return clamp01((front - dist) / span);
}

const Firehouse: React.FC<{ front?: number }> = ({ front }) => {
  const { x, z, w, d } = FIREHOUSE;
  const dist = Math.hypot(x - TANK.x, z - TANK.z) - w / 2;
  const hit = easeOutCubic(hitProgress(front, dist, 1.8));
  const crush = easeOutCubic(hitProgress(front, dist + 1.2, 1.4));
  const lower = 1.2 * (1 - 0.5 * crush);
  const mats = useMemo(() => {
    const tex = facadeTexture(1);
    const wallLow = new THREE.MeshStandardMaterial({ map: tex.map, color: '#c9b8a8', roughness: 0.85 });
    const wallHigh = new THREE.MeshStandardMaterial({ map: tex.map, color: '#d8c4b2', roughness: 0.85 });
    const roof = new THREE.MeshStandardMaterial({ color: '#26211d', roughness: 0.92 });
    return {
      low: [wallLow, wallLow, roof, roof, wallLow, wallLow],
      high: [wallHigh, wallHigh, roof, roof, wallHigh, wallHigh],
      dispose: () => {
        wallLow.dispose();
        wallHigh.dispose();
        roof.dispose();
      },
    };
  }, []);
  useEffect(() => () => mats.dispose(), [mats]);

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.06, 0]} receiveShadow castShadow>
        <boxGeometry args={[w + 0.3, 0.12, d + 0.3]} />
        <meshStandardMaterial color="#6f675e" roughness={0.9} />
      </mesh>
      <group position={[-1.05 * hit, 0.12 - 0.05 * hit, -0.55 * hit]} rotation={[0.05 * hit, 0.22 * hit, 0.1 * hit]}>
        <mesh position={[0, lower / 2, 0]} castShadow receiveShadow material={mats.low}>
          <boxGeometry args={[w, lower, d]} />
        </mesh>
        {/* Engine bay doors facing the yard */}
        {[-0.6, 0.6].map((o) => (
          <mesh key={o} position={[w / 2 + 0.005, lower * 0.42, o]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.8, lower * 0.8]} />
            <meshStandardMaterial color="#2a1a12" roughness={0.6} />
          </mesh>
        ))}
        <group position={[0, lower, 0]} rotation={[0, 0, -0.12 * crush]}>
          <mesh position={[0, 0.6, 0]} castShadow receiveShadow material={mats.high}>
            <boxGeometry args={[w, 1.2, d]} />
          </mesh>
          <mesh position={[0, 1.27, 0]} castShadow>
            <boxGeometry args={[w + 0.12, 0.14, d + 0.12]} />
            <meshStandardMaterial color="#3a2c24" roughness={0.7} />
          </mesh>
          {/* Hose tower */}
          <mesh position={[-w / 2 + 0.35, 1.9, -d / 2 + 0.35]} castShadow material={mats.high}>
            <boxGeometry args={[0.6, 1.3, 0.6]} />
          </mesh>
          <mesh position={[-w / 2 + 0.35, 2.58, -d / 2 + 0.35]} castShadow>
            <boxGeometry args={[0.68, 0.08, 0.68]} />
            <meshStandardMaterial color="#26211d" roughness={0.88} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------------------
// Wooden houses beside the tank (swept towards the elevated railway)
// ---------------------------------------------------------------------------
function makeGableRoof(w: number, d: number, peak: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.1, 0);
  shape.lineTo(w / 2 + 0.1, 0);
  shape.lineTo(0, peak);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.16, bevelEnabled: false });
  geo.translate(0, 0, -(d + 0.16) / 2);
  return geo;
}

const Houses: React.FC<{ front?: number }> = ({ front }) => {
  const clap = clapboardTexture();
  const roofs = useMemo(() => HOUSES.map((hs) => makeGableRoof(hs.w, hs.d, 0.72)), []);
  useEffect(() => () => roofs.forEach((r) => r.dispose()), [roofs]);
  return (
    <group>
      {HOUSES.map((hs, i) => {
        const dx = hs.x - TANK.x;
        const dz = hs.z - TANK.z;
        const dist = Math.hypot(dx, dz);
        const dir: [number, number] = [dx / dist, dz / dist];
        const hit = easeOutCubic(hitProgress(front, dist - hs.w / 2, 2.2));
        const push = 2.4 * hit;
        return (
          <group
            key={i}
            position={[hs.x + dir[0] * push, -0.12 * hit, hs.z + dir[1] * push + 1.2 * hit]}
            rotation={[0.18 * hit, hs.yaw + 0.6 * hit * (i ? -1 : 1), -0.22 * hit]}
          >
            <mesh position={[0, hs.h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[hs.w, hs.h, hs.d]} />
              <meshStandardMaterial map={clap.map} bumpMap={clap.bumpMap} bumpScale={0.4} roughness={0.85} />
            </mesh>
            <mesh position={[0, hs.h, 0]} geometry={roofs[i]} castShadow>
              <meshStandardMaterial color="#352c26" roughness={0.82} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

// ---------------------------------------------------------------------------
// Atlantic Avenue elevated railway
// ---------------------------------------------------------------------------
const EL_COLS = Array.from({ length: 12 }, (_, k) => BASE.x0 + 1.25 + k * EL.spacing);
function columnDamage(front: number | undefined, k: number): number {
  const x = EL_COLS[k];
  const dist = Math.hypot(x - TANK.x, EL.z - TANK.z);
  const severity = smooth(dist, 11.8, 7.6);
  return severity * easeOutCubic(hitProgress(front, dist - 0.4, 1.3));
}

const SteelMat: React.FC = () => <meshStandardMaterial color="#27302b" metalness={0.65} roughness={0.5} />;

const ElevatedRailway: React.FC<{ front?: number; trainX?: number | null }> = ({ front, trainX }) => {
  const dmg = EL_COLS.map((_, k) => columnDamage(front, k));
  return (
    <group>
      {EL_COLS.map((x, k) => {
        const d = dmg[k];
        return (
          <group key={k} position={[x, 0, EL.z]}>
            {[-0.5, 0.5].map((o) => (
              <group key={o} position={[0, 0, o]} rotation={[0.62 * d, 0, -Math.sign(x || 1) * 0.22 * d]}>
                <mesh position={[0, EL.y / 2, 0]} castShadow>
                  <boxGeometry args={[0.13, EL.y, 0.13]} />
                  <SteelMat />
                </mesh>
              </group>
            ))}
            {/* Column cap beam */}
            <mesh position={[0, EL.y - 0.06 - 1.1 * d, 0]} rotation={[0.3 * d, 0, 0]} castShadow>
              <boxGeometry args={[0.2, 0.18, 1.4]} />
              <SteelMat />
            </mesh>
          </group>
        );
      })}
      {EL_COLS.slice(0, -1).map((x, k) => {
        const a = dmg[k];
        const b = dmg[k + 1];
        const sag = 0.5 * (a + b);
        return (
          <group key={k} position={[x + EL.spacing / 2, EL.y + 0.1 - 1.2 * sag, EL.z]} rotation={[0.25 * sag, 0, 0.45 * (a - b)]}>
            {[-0.45, 0.45].map((o) => (
              <mesh key={o} position={[0, 0, o]} castShadow receiveShadow>
                <boxGeometry args={[EL.spacing, 0.34, 0.1]} />
                <SteelMat />
              </mesh>
            ))}
            {Array.from({ length: 8 }, (_, j) => (
              <mesh key={j} position={[-EL.spacing / 2 + 0.16 + j * 0.31, 0.2, 0]} castShadow>
                <boxGeometry args={[0.08, 0.05, 1.15]} />
                <meshStandardMaterial color="#3a2b20" roughness={0.9} />
              </mesh>
            ))}
            {[-EL.gauge / 2, EL.gauge / 2].map((o) => (
              <mesh key={o} position={[0, 0.25, o]}>
                <boxGeometry args={[EL.spacing, 0.03, 0.03]} />
                <meshStandardMaterial color="#9a9690" metalness={0.9} roughness={0.3} />
              </mesh>
            ))}
          </group>
        );
      })}
      {trainX != null && <ElTrain x={trainX} />}
    </group>
  );
};

const ElTrain: React.FC<{ x: number }> = ({ x }) => (
  <group position={[x, EL.y + 0.62, EL.z]}>
    {[0, -2.45].map((o) => (
      <group key={o} position={[o, 0, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.3, 0.62, 0.86]} />
          <meshStandardMaterial color="#4b3b2a" roughness={0.6} metalness={0.2} />
        </mesh>
        {/* Window band, warm interior */}
        {[-0.435, 0.435].map((s) => (
          <mesh key={s} position={[0, 0.08, s]}>
            <boxGeometry args={[2.0, 0.18, 0.005]} />
            <meshStandardMaterial color="#1a1410" emissive="#c98a3a" emissiveIntensity={0.55} />
          </mesh>
        ))}
        <mesh position={[0, 0.36, 0]} castShadow>
          <boxGeometry args={[2.36, 0.1, 0.9]} />
          <meshStandardMaterial color="#2a2420" roughness={0.7} />
        </mesh>
      </group>
    ))}
  </group>
);

// ---------------------------------------------------------------------------
// White architectural scale figures
// ---------------------------------------------------------------------------
const Figures: React.FC<{ figures: FigureSpec[] }> = ({ figures }) => (
  <group>
    {figures.map((f, i) => {
      const h = f.h ?? 0.58;
      const sinkY = -(f.sink ?? 0) * h;
      return (
        <group key={i} position={[f.x, sinkY, f.z]} rotation={[f.lean ?? 0, f.yaw ?? 0, 0]}>
          <mesh position={[0, h * 0.42, 0]} castShadow>
            <capsuleGeometry args={[h * 0.12, h * 0.52, 4, 10]} />
            <meshStandardMaterial color="#f1ede6" roughness={0.75} />
          </mesh>
          <mesh position={[0, h * 0.9, 0]} castShadow>
            <sphereGeometry args={[h * 0.1, 14, 10]} />
            <meshStandardMaterial color="#f1ede6" roughness={0.75} />
          </mesh>
          {f.bucket && (
            <mesh position={[h * 0.2, h * 0.2, 0.02]} castShadow>
              <cylinderGeometry args={[h * 0.08, h * 0.06, h * 0.14, 12, 1, true]} />
              <meshStandardMaterial color="#8e8a84" metalness={0.7} roughness={0.35} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      );
    })}
  </group>
);

// ---------------------------------------------------------------------------
// The tank: 24 riveted plate panels hinged at the base so they can peel open
// ---------------------------------------------------------------------------
const PANEL_DELTA = (Math.PI * 2) / TANK.panels;
const panelAngle = (i: number) => (i + 0.5) * PANEL_DELTA;
const angDist = (a: number) => {
  const w = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.min(w, Math.PI * 2 - w);
};

/** Places geometry authored around the tank axis into the panel's hinge frame */
function toHinge(phi: number): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(0, 0, -TANK.r).multiply(new THREE.Matrix4().makeRotationY(-phi));
}

interface PanelGeo {
  shell: THREE.BufferGeometry;
  seams: THREE.BufferGeometry;
  rivets: THREE.Matrix4[];
}

function buildPanel(i: number): PanelGeo {
  const phi = panelAngle(i);
  const m = toHinge(phi);
  const shell = new THREE.CylinderGeometry(TANK.r, TANK.r, TANK.h, 8, TANK.courses, true, phi - PANEL_DELTA / 2, PANEL_DELTA);
  shell.translate(0, TANK.h / 2, 0);
  shell.applyMatrix4(m);

  // Lap seams: slightly proud horizontal bands + one vertical butt strap
  const parts: THREE.BufferGeometry[] = [];
  for (let c = 1; c < TANK.courses; c++) {
    const y = (c * TANK.h) / TANK.courses;
    const band = new THREE.CylinderGeometry(TANK.r + 0.018, TANK.r + 0.018, 0.06, 8, 1, true, phi - PANEL_DELTA / 2, PANEL_DELTA);
    band.translate(0, y, 0);
    parts.push(band);
  }
  const strap = new THREE.BoxGeometry(0.07, TANK.h, 0.02);
  strap.translate(0, TANK.h / 2, TANK.r + 0.012);
  strap.applyMatrix4(new THREE.Matrix4().makeRotationY(phi - PANEL_DELTA / 2));
  parts.push(strap);
  const seams = mergeGeometries(parts);
  seams.applyMatrix4(m);

  const rivets: THREE.Matrix4[] = [];
  const place = (theta: number, y: number) => {
    const p = new THREE.Vector3(Math.sin(theta) * (TANK.r + 0.03), y, Math.cos(theta) * (TANK.r + 0.03)).applyMatrix4(m);
    rivets.push(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
  };
  const perSeam = 9;
  for (let c = 1; c < TANK.courses; c++) {
    const y = (c * TANK.h) / TANK.courses;
    for (let k = 0; k < perSeam; k++) {
      const th = phi - PANEL_DELTA / 2 + ((k + 0.5) / perSeam) * PANEL_DELTA;
      place(th, y - 0.018);
      place(th, y + 0.018);
    }
  }
  // Vertical strap rivets (skip the street-side seam: those are the ones that fly)
  if (i !== 0) {
    for (let k = 0; k < 40; k++) place(phi - PANEL_DELTA / 2, 0.08 + (k / 39) * (TANK.h - 0.16));
  }
  return { shell, seams, rivets };
}

function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  let count = 0;
  for (const p of nonIndexed) count += p.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  let o = 0;
  for (const p of nonIndexed) {
    pos.set(p.attributes.position.array as Float32Array, o * 3);
    nor.set(p.attributes.normal.array as Float32Array, o * 3);
    o += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/** Rivets on the street-side seam, in pop order */
const SEAM_RIVETS = (() => {
  const list: Array<{ y: number; side: number; order: number }> = [];
  for (let k = 0; k < 44; k++) {
    const y = 0.08 + (k / 43) * (TANK.h - 0.16);
    for (const side of [-1, 1]) {
      // The crack starts at a rivet hole in the lower courses and unzips both ways
      const order = Math.abs(y - 1.1) / TANK.h + 0.012 * hash(k, side + 2, 5);
      list.push({ y, side, order });
    }
  }
  return list;
})();
export const RIVET_UNZIP_SEC = 1.45;

const rivetGeo = new THREE.SphereGeometry(0.03, 5, 4);

const Tank: React.FC<{ s: MolassesState; clip: THREE.Plane[] }> = ({ s, clip }) => {
  const panels = useMemo(() => Array.from({ length: TANK.panels }, (_, i) => buildPanel(i)), []);
  useEffect(() => () => panels.forEach((p) => (p.shell.dispose(), p.seams.dispose())), [panels]);
  const shellMat = useDispose(useMemo(makeShellMaterial, []));
  const seamMat = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.6, roughness: 0.45 }), []));
  const rivetMat = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d8880', metalness: 0.85, roughness: 0.3 }), []));
  const dripMat = useDispose(
    useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          color: MOLASSES_DARK,
          alphaMap: dripTexture().map,
          transparent: true,
          roughness: 0.15,
          metalness: 0.1,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      []
    )
  );

  const paintY = s.paintY ?? -1;
  shellMat.userData.paintY.value = paintY;
  const painted = clamp01(paintY / TANK.h);
  const tint = new THREE.Color().lerpColors(PAINT_BLUE, PAINT_BROWN, painted);
  seamMat.color.copy(tint).multiplyScalar(1.1);
  for (const m of [shellMat, seamMat, rivetMat]) m.clippingPlanes = clip;

  const burst = s.burstAge ?? null;
  const rivetAge = s.rivetAge ?? null;
  const leaks = s.leaks ?? 0;
  dripMat.opacity = (s.leakContrast ?? 1) * smooth(leaks, 0, 0.15);

  const intact = burst === null;
  const fill = s.fill ?? 0;
  const innerLevel = intact ? fill * TANK.h : Math.max(0.0, s.flood?.inner ?? 0);

  return (
    <group position={[TANK.x, 0, TANK.z]}>
      {/* Concrete footing (the slab still lies under today's Langone Park) */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[TANK.r + 0.35, TANK.r + 0.4, 0.08, 64]} />
        <meshStandardMaterial color="#7d766d" roughness={0.9} />
      </mesh>
      {panels.map((p, i) => {
        const phi = panelAngle(i);
        const away = angDist(phi) / Math.PI;
        let peel = 0;
        let slide = 0;
        let yaw = 0;
        if (burst !== null) {
          const e = easeOutCubic(range(burst, away * 0.42, away * 0.42 + 0.85));
          const reach = Math.pow(1 - away, 1.6);
          peel = 1.38 * reach * e + 0.05 * e;
          slide = 0.9 * reach * e;
          const side = Math.sin(phi) >= 0 ? 1 : -1;
          yaw = side * 0.32 * reach * e;
        }
        return (
          <group key={i} position={[Math.sin(phi) * (TANK.r + slide), 0, Math.cos(phi) * (TANK.r + slide)]} rotation={[0, phi + yaw, 0]}>
            <group rotation={[peel, 0, 0]}>
              <mesh geometry={p.shell} material={shellMat} castShadow receiveShadow />
              <mesh geometry={p.seams} material={seamMat} castShadow />
              <Rivets matrices={p.rivets} material={rivetMat} />
            </group>
          </group>
        );
      })}
      <SeamRivets age={rivetAge} material={rivetMat} />
      {/* Roof cone: drops into the tank as the wall gives way */}
      <Roof burst={burst} clip={clip} tint={tint} />
      {/* Molasses column inside the intact tank (visible through the section cut) */}
      {innerLevel > 0.01 && intact && <InnerMolasses level={innerLevel} clip={clip} cut={s.cutaway ?? 0} />}
      {(s.testWater ?? 0) > 0.001 && <TestWater opacity={s.testWater ?? 0} clip={clip} cut={s.cutaway ?? 0} />}
      {leaks > 0.001 && intact && <Drips leaks={leaks} material={dripMat} />}
    </group>
  );
};

const Rivets: React.FC<{ matrices: THREE.Matrix4[]; material: THREE.Material }> = ({ matrices, material }) => {
  const mesh = useMemo(() => {
    const im = new THREE.InstancedMesh(rivetGeo, material, matrices.length);
    matrices.forEach((m, k) => im.setMatrixAt(k, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false;
    return im;
  }, [matrices, material]);
  useEffect(() => () => { mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
};

/** The street-side strap rivets: they shear off in sequence like machine gun fire */
const SeamRivets: React.FC<{ age: number | null; material: THREE.Material }> = ({ age, material }) => {
  const mesh = useMemo(() => new THREE.InstancedMesh(rivetGeo, material, SEAM_RIVETS.length), [material]);
  useEffect(() => () => { mesh.dispose(); }, [mesh]);
  const m = new THREE.Matrix4();
  SEAM_RIVETS.forEach((r, k) => {
    const th = r.side * 0.03;
    const base = new THREE.Vector3(Math.sin(th) * (TANK.r + 0.03), r.y, Math.cos(th) * (TANK.r + 0.03));
    let p = base;
    if (age !== null) {
      const dt = age - r.order * RIVET_UNZIP_SEC;
      if (dt > 0) {
        const v = 6 + 3 * hash(k, 3, 11);
        p = base
          .clone()
          .add(new THREE.Vector3(r.side * 1.4 * dt, 0, 1).multiplyScalar(v * dt))
          .add(new THREE.Vector3(0, 1.2 * dt - 4.9 * dt * dt, 0));
      }
    }
    m.makeTranslation(p.x, p.y, p.z);
    mesh.setMatrixAt(k, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

const Roof: React.FC<{ burst: number | null; clip: THREE.Plane[]; tint: THREE.Color }> = ({ burst, clip, tint }) => {
  const drop = burst === null ? 0 : easeOutCubic(range(burst, 0.15, 0.95));
  if (drop > 0.98) return null;
  return (
    <group
      position={[0, TANK.h - drop * (TANK.h + 0.5), 0.3 * drop]}
      rotation={[0.48 * drop, 0, 0.18 * drop]}
      scale={[1 - 0.15 * drop, 1, 1 - 0.15 * drop]}
    >
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <coneGeometry args={[TANK.r + 0.06, 0.6, 72, 1, true]} />
        <meshStandardMaterial color={tint} metalness={0.5} roughness={0.55} side={THREE.DoubleSide} clippingPlanes={clip} />
      </mesh>
      <mesh position={[0, 0.66, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.32, 0.18, 20]} />
        <meshStandardMaterial color="#3a3430" metalness={0.5} roughness={0.5} clippingPlanes={clip} />
      </mesh>
    </group>
  );
};

export const molassesMaterialProps = {
  color: '#ffffff',
  roughness: 0.14,
  metalness: 0.16,
  envMapIntensity: 1.75,
};

const InnerMolasses: React.FC<{ level: number; clip: THREE.Plane[]; cut: number }> = ({ level, clip, cut }) => {
  const c = THREE.MathUtils.lerp(TANK.r + 0.2, 0, cut);
  const half = Math.sqrt(Math.max(0, TANK.r * TANK.r - c * c)) - 0.03;
  return (
    <group>
      <mesh position={[0, level / 2, 0]}>
        <cylinderGeometry args={[TANK.r - 0.03, TANK.r - 0.03, level, 64]} />
        <meshStandardMaterial {...molassesMaterialProps} color={MOLASSES_DARK} clippingPlanes={clip} side={THREE.DoubleSide} />
      </mesh>
      {cut > 0.02 && half > 0.05 && (
        <mesh position={[0, level / 2, c - 0.002]}>
          <planeGeometry args={[half * 2, level]} />
          <meshStandardMaterial {...molassesMaterialProps} color="#5e2708" emissive="#7d370a" emissiveIntensity={0.42} />
        </mesh>
      )}
    </group>
  );
};

/** The December 1915 acceptance test: just 6 inches (0.05 units) of water */
const TestWater: React.FC<{ opacity: number; clip: THREE.Plane[]; cut: number }> = ({ opacity, clip, cut }) => {
  const c = THREE.MathUtils.lerp(TANK.r + 0.2, 0, cut);
  const half = Math.sqrt(Math.max(0, TANK.r * TANK.r - c * c)) - 0.03;
  return (
    <group>
      <mesh position={[0, 0.08 + 0.025, 0]}>
        <cylinderGeometry args={[TANK.r - 0.03, TANK.r - 0.03, 0.05, 64]} />
        <meshStandardMaterial color="#59c2ea" emissive="#1d7ea6" emissiveIntensity={0.65} transparent opacity={opacity} roughness={0.08} clippingPlanes={clip} />
      </mesh>
      {cut > 0.02 && half > 0.05 && (
        <mesh position={[0, 0.105, c - 0.002]}>
          <planeGeometry args={[half * 2, 0.05]} />
          <meshBasicMaterial color="#8fe3ff" transparent opacity={opacity} />
        </mesh>
      )}
    </group>
  );
};

/** Drip streaks running down the street-facing courses, plus the puddles kids scraped up */
const DRIPS = Array.from({ length: 14 }, (_, k) => {
  const theta = -0.95 + (k / 13) * 1.9 + 0.04 * (hash(k, 1, 31) - 0.5);
  const course = 1 + Math.floor(hash(k, 2, 31) * 5);
  return { theta, top: (course * TANK.h) / TANK.courses, w: 0.35 + 0.25 * hash(k, 3, 31) };
});

const Drips: React.FC<{ leaks: number; material: THREE.Material }> = ({ leaks, material }) => (
  <group>
    {DRIPS.map((d, k) => {
      const len = d.top * smooth(leaks, 0.05 * (k % 4), 0.55 + 0.1 * (k % 3));
      if (len < 0.02) return null;
      const r = TANK.r + 0.035;
      return (
        <group key={k} rotation={[0, d.theta, 0]}>
          <mesh position={[0, d.top - len / 2, r]} material={material}>
            <planeGeometry args={[d.w, len]} />
          </mesh>
        </group>
      );
    })}
    {DRIPS.filter((_, k) => k % 2 === 0).map((d, k) => {
      const a = smooth(leaks, 0.45, 1);
      if (a < 0.01) return null;
      const r = TANK.r + 0.25 + 0.2 * hash(k, 5, 31);
      return (
        <mesh key={`p${k}`} position={[Math.sin(d.theta) * r, 0.085, Math.cos(d.theta) * r]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.6, 1]}>
          <circleGeometry args={[0.18 + 0.2 * a, 20]} />
          <meshStandardMaterial {...molassesMaterialProps} color={MOLASSES_DARK} />
        </mesh>
      );
    })}
  </group>
);

// ---------------------------------------------------------------------------
// The flood: radial polar mesh around the tank so the wave front is silky smooth
// ---------------------------------------------------------------------------
const POLAR_ANG = 96;
const POLAR_RAD = 48;

function buildPolarFloodGeometry(): THREE.BufferGeometry {
  const verts = (POLAR_RAD + 1) * (POLAR_ANG + 1);
  const pos = new Float32Array(verts * 3);
  const col = new Float32Array(verts * 3);
  const idx: number[] = [];
  const stride = POLAR_ANG + 1;
  for (let ir = 0; ir < POLAR_RAD; ir++) {
    for (let ia = 0; ia < POLAR_ANG; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const MolassesSheet: React.FC<{ flood: FloodState; t: number; tankIntact: boolean }> = ({ flood, t, tankIntact }) => {
  const geo = useMemo(buildPolarFloodGeometry, []);
  useDispose(geo);
  const mat = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ ...molassesMaterialProps, vertexColors: true }), []));

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = geo.attributes.color as THREE.BufferAttribute;
  const dark = new THREE.Color(MOLASSES_DARK);
  const amber = new THREE.Color('#a45314');
  const cold = new THREE.Color('#140802');
  const tmp = new THREE.Color();

  const stride = POLAR_ANG + 1;
  for (let ia = 0; ia <= POLAR_ANG; ia++) {
    const theta = (ia / POLAR_ANG) * Math.PI * 2;
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    const align = Math.max(0, sx * RUPTURE_DIR[0] + cz * RUPTURE_DIR[1]);
    const lobe = 1 + 0.055 * Math.sin(theta * 5 + 0.4) + 0.03 * Math.cos(theta * 9 - 0.8);
    const maxR = Math.max(TANK.r + 0.05, flood.front * (0.76 + 0.24 * align) * lobe);

    for (let ir = 0; ir <= POLAR_RAD; ir++) {
      const u = ir / POLAR_RAD;
      const r = u * maxR;
      const rawX = TANK.x + sx * r;
      const rawZ = TANK.z + cz * r;
      const x = THREE.MathUtils.clamp(rawX, BASE.x0 + 0.05, BASE.x1 - 0.05);
      const z = THREE.MathUtils.clamp(rawZ, BASE.z0 + 0.05, BASE.z1 - 0.05);
      const inTank = r < TANK.r - 0.05;
      const h = inTank && tankIntact ? 0 : floodHeight(x, z, flood, t);
      const g = groundY(x, z);
      // Outer ring tucks neatly onto the ground plane so there is never a jagged cliff
      const edgeTuck = 1 - smooth(u, 0.96, 1.0);
      const y = g + h * edgeTuck + 0.015 * edgeTuck - 0.02 * (1 - edgeTuck);

      const idx = ir * stride + ia;
      pos.setXYZ(idx, x, y, z);

      const glow = THREE.MathUtils.clamp(
        0.55 * smooth(h, 0.04, 0.22) * (1 - smooth(h, 0.35, 1.0)) + 0.65 * smooth(h, 0.85, 2.3),
        0,
        1
      );
      tmp.lerpColors(dark, amber, glow * (1 - 0.82 * flood.thick));
      tmp.lerp(cold, flood.thick * 0.55);
      col.setXYZ(idx, tmp.r, tmp.g, tmp.b);
    }
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  mat.roughness = THREE.MathUtils.lerp(0.13, 0.48, flood.thick);
  mat.metalness = THREE.MathUtils.lerp(0.18, 0.04, flood.thick);

  return <mesh geometry={geo} material={mat} receiveShadow />;
};

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------
export const MolassesModel: React.FC<{ state: MolassesState }> = ({ state: s }) => {
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), []);
  const cut = s.cutaway ?? 0;
  plane.constant = TANK.z + THREE.MathUtils.lerp(TANK.r + 0.2, 0, cut);
  const clip = cut > 0.001 ? [plane] : [];
  const front = s.flood?.front;

  return (
    <group>
      <Ground />
      <Row />
      <Firehouse front={front} />
      <Houses front={front} />
      <ElevatedRailway front={front} trainX={s.trainX} />
      <Tank s={s} clip={clip} />
      {s.figures && <Figures figures={s.figures} />}
      {s.flood && <MolassesSheet flood={s.flood} t={s.t} tankIntact={s.burstAge == null} />}
    </group>
  );
};
