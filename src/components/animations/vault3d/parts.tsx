import React, { useEffect, useMemo } from 'react';
import { staticFile } from 'remotion';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry, merge, sweep } from '../cable3d/geometry';
import { lin } from '../cable3d/shaders';
import { shatteredPane } from './fracture';
import { DIM, once } from './geometry';
import { glassMaterial, glowMat, HALO_FRAG, HALO_VERT } from './materials';
import { GLASS_LAYER, grab } from './VaultStage';

export const mat4 = (pos: Vec3, rot: Vec3 = [0, 0, 0], scale: Vec3 | number = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale)
  );

/** Repeated part: one geometry, many poses */
export const Inst: React.FC<{ geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4[]; shadow?: boolean }> = ({ geo, mat, at, shadow = true }) => {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, at.length);
    m.frustumCulled = false;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, mat, at.length]);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  at.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  useEffect(() => () => void mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
};

export const Part: React.FC<{ geo: THREE.BufferGeometry; mat: THREE.Material; pos?: Vec3; rot?: Vec3; scale?: number | Vec3; shadow?: boolean }> = ({ geo, mat, pos, rot, scale, shadow = true }) => (
  <mesh geometry={geo} material={mat} position={pos} rotation={rot} scale={scale} castShadow={shadow} receiveShadow />
);

/** Unlit HDR part whose brightness changes per frame */
export const Lit: React.FC<{ geo: THREE.BufferGeometry; color: string; gain: number; pos?: Vec3; rot?: Vec3; scale?: number | Vec3 }> = ({ geo, color, gain, ...p }) => {
  const m = useMemo(() => glowMat(color, 1), [color]);
  const v = lin(color, gain);
  m.color.setRGB(v.x, v.y, v.z, THREE.LinearSRGBColorSpace);
  useEffect(() => () => m.dispose(), [m]);
  return <mesh geometry={geo} material={m} {...{ position: p.pos, rotation: p.rot, scale: p.scale }} />;
};

export const Halo: React.FC<{ pos: Vec3; size: number; color: string; gain: number }> = ({ pos, size, color, gain }) => {
  const m = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Vector3() }, uSize: { value: 1 } },
    }),
    []
  );
  useEffect(() => () => m.dispose(), [m]);
  m.uniforms.uColor.value.copy(lin(color, gain));
  m.uniforms.uSize.value = size;
  if (gain <= 0.001) return null;
  return <mesh geometry={once('halo', () => new THREE.PlaneGeometry(2, 2))} material={m} position={pos} frustumCulled={false} renderOrder={20} />;
};

export interface GlassPose {
  /** Radius the crack front has reached; 0 = flawless */
  crack: number;
  /** Seconds since the pane let go; 0 = still standing */
  burst: number;
  impact: [number, number];
  glow?: number;
  /** Fewer, larger shards for stills */
  bold?: boolean;
  /** Heat bleeding into the sheet around the drill */
  hot?: number;
  push?: Vec3;
}
/** Tempered pane, always built from its own shards, so whole, crazed and exploding are one object */
export const GlassPane: React.FC<{ pose: GlassPose; pos?: Vec3 }> = ({ pose, pos = [0, 0, DIM.paneZ] }) => {
  const [ix, iy] = pose.impact;
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(once(`pane-${ix}-${iy}-${pose.bold}`, () => shatteredPane([ix, iy], pose.bold)), glassMaterial());
    m.layers.set(GLASS_LAYER);
    m.frustumCulled = false;
    m.onBeforeRender = () => {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.tGrab.value = grab.texture;
      u.uRes.value.copy(grab.size);
      (m.material as THREE.ShaderMaterial).uniformsNeedUpdate = true;
    };
    return m;
  }, [ix, iy, pose.bold]);
  useEffect(() => () => (mesh.material as THREE.Material).dispose(), [mesh]);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uT.value = pose.burst;
  u.uCrack.value = pose.crack;
  u.uImpact.value.set(ix, iy);
  u.uGlow.value = pose.glow ?? 1;
  u.uHotGain.value = pose.hot ?? 0;
  u.uPush.value.set(...(pose.push ?? [0, 0, 0]));
  mesh.position.set(...pos);
  return <primitive object={mesh} />;
};

const STRANDS = 7;
/** Braided steel cable along any path: one core, six laid strands */
export function braid(path: (u: number) => Vec3, r: number, lay: number, segs: number): THREE.BufferGeometry {
  const p = (u: number) => new THREE.Vector3(...path(u));
  const up = new THREE.Vector3(0.31, 0.17, 0.93).normalize();
  return merge(
    Array.from({ length: STRANDS }, (_, k) =>
      sweep(
        (u) => {
          const c = p(u);
          if (k === 0) return [c.x, c.y, c.z];
          const t = p(Math.min(1, u + 0.01)).sub(p(Math.max(0, u - 0.01))).normalize();
          const a = new THREE.Vector3().crossVectors(t, up).normalize();
          const b = new THREE.Vector3().crossVectors(t, a);
          const th = (k / 6) * Math.PI * 2 + u * lay;
          c.addScaledVector(a, Math.cos(th) * r * 0.66).addScaledVector(b, Math.sin(th) * r * 0.66);
          return [c.x, c.y, c.z];
        },
        { radius: k === 0 ? r * 0.4 : r * 0.36, segs, radial: 6, caps: true }
      )
    )
  );
}

/** Geometry that is rebuilt whenever its key changes and freed afterwards */
export function useGeo(build: () => THREE.BufferGeometry, deps: React.DependencyList): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(build, deps);
  useEffect(() => () => g.dispose(), [g]);
  return g;
}

/** Ballistic hot swarf leaving `at`: a pure function of `t`, emitted between `from` and `to` */
export const Sparks: React.FC<{ at: Vec3; dir: Vec3; t: number; from: number; to: number; count?: number; speed?: number; seed?: number; gain?: number }> = ({
  at, dir, t, from, to, count = 90, speed = 3.2, seed = 5, gain = 9,
}) => {
  const geo = once('spark', () => new THREE.BoxGeometry(1, 1, 1));
  const mat = once(`spark-mat-${gain}`, () => glowMat('#ffb347', gain));
  const at4: THREE.Matrix4[] = [];
  const rnd = mulberry(seed);
  const q = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < count; i++) {
    const [r0, r1, r2, r3, r4] = [rnd(), rnd(), rnd(), rnd(), rnd()];
    const life = 0.22 + 0.4 * r4;
    const born = from + (to - from) * r0;
    // Continuous emission: each spark re-fires on its own period while the drill bites
    const age = t - born;
    if (age < 0 || age > life || born > to) {
      at4.push(new THREE.Matrix4().makeScale(0, 0, 0));
      continue;
    }
    const a = r1 * Math.PI * 2;
    const v = new THREE.Vector3(dir[0] + Math.cos(a) * 0.75 * r2, dir[1] + Math.sin(a) * 0.75 * r2 + 0.15, dir[2] + (r3 - 0.5) * 0.5).normalize().multiplyScalar(speed * (0.45 + 0.8 * r3));
    const p = new THREE.Vector3(...at).addScaledVector(v, age);
    p.y -= 2.6 * age * age;
    const vel = v.clone();
    vel.y -= 5.2 * age;
    q.setFromUnitVectors(X, vel.clone().normalize());
    const f = 1 - age / life;
    at4.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(0.03 + 0.028 * vel.length() * f, 0.009 * f + 0.002, 0.009 * f + 0.002)));
  }
  return <Inst geo={geo} mat={mat} at={at4} shadow={false} />;
};

/** Canvas-drawn label texture (dials, engraving), cached per tab */
export function label(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  return once(`label-${key}`, () => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d') as CanvasRenderingContext2D);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}
export const ANTON = 'fonts/anton/anton-latin-400-normal.woff2';
export const antonUrl = () => staticFile(ANTON);
