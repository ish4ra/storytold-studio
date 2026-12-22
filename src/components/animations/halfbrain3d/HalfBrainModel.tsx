import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { makeRng } from '../brain3d/brainData';
import {
  CortexMesh,
  getArcs,
  getHemisphere,
  getHindbrain,
  getHull,
  getNetwork,
  getShatter,
  getSlice,
  NetworkSpec,
  Side,
  TubeSet,
  Vec3,
} from './cortex';
import {
  ARCBAND_FRAG,
  ARC_FRAG,
  ARC_VERT,
  BLADE_FRAG,
  CORTEX_FRAG,
  CORTEX_VERT,
  DUST_FRAG,
  EMIT_VERT,
  FLUID_FRAG,
  lin,
  MOTE_VERT,
  NODE_FRAG,
  NODE_VERT,
  RING_FRAG,
  RING_VERT,
  SHATTER_VERT,
  SLICE_FRAG,
  SLICE_VERT,
  TUBE_FRAG,
  TUBE_VERT,
} from './materials';
import { useStage } from './HalfBrainStage';

type Uniforms = Record<string, number>;

const attr = (g: THREE.BufferGeometry, name: string, a: Float32Array, n: number) =>
  g.setAttribute(name, new THREE.BufferAttribute(a, n));

const setNums = (m: THREE.ShaderMaterial, u: Uniforms) => {
  for (const k in u) m.uniforms[k].value = u[k];
};

const numUniforms = (names: string[]) => Object.fromEntries(names.map((n) => [n, { value: 0 }]));

/** Builds a three.js object once, disposes it on unmount */
function useObject<T extends THREE.Object3D>(make: () => T, deps: React.DependencyList): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const obj = useMemo(make, deps);
  useEffect(
    () => () => {
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
    },
    [obj]
  );
  return obj;
}

const PREMULTIPLIED = {
  transparent: true,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

const ADDITIVE = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
} as const;

// ---------------------------------------------------------------------------
// Cortex
// ---------------------------------------------------------------------------
export interface CortexLook {
  /** 0 solid ivory .. 1 clear glass shell */
  glass?: number;
  /** 0 ivory .. 1 poured gold */
  gilt?: number;
  /** Gold light in the sulci */
  vein?: number;
  /** Glow of the exposed inner wall (corpus callosum) */
  inner?: number;
  /** 0 whole .. 1.05 gone */
  dissolve?: number;
  storm?: number;
  blade?: number;
  bladeY?: number;
  scanZ?: number;
  scan?: number;
  wave?: number;
  waveAmp?: number;
  dim?: number;
  fade?: number;
}

const CORTEX_UNIFORMS = [
  'uTime', 'uGlass', 'uGilt', 'uVein', 'uInner', 'uDissolve', 'uStorm', 'uBlade', 'uBladeY',
  'uScanZ', 'uScan', 'uWave', 'uWaveAmp', 'uDim', 'uFade', 'uBack',
];

const Cortex: React.FC<{ mesh: CortexMesh; look: CortexLook }> = ({ mesh, look: l }) => {
  const { time } = useStage();
  const obj = useObject(() => {
    const g = new THREE.BufferGeometry();
    attr(g, 'position', mesh.position, 3);
    attr(g, 'normal', mesh.normal, 3);
    attr(g, 'crest', mesh.crest, 1);
    attr(g, 'order', mesh.order, 1);
    attr(g, 'callosum', mesh.callosum, 1);
    g.setIndex(new THREE.BufferAttribute(mesh.index, 1));
    const mat = (o: THREE.ShaderMaterialParameters) =>
      new THREE.ShaderMaterial({
        vertexShader: CORTEX_VERT,
        fragmentShader: CORTEX_FRAG,
        uniforms: numUniforms(CORTEX_UNIFORMS),
        ...o,
      });
    const solid = new THREE.Mesh(g, mat({ side: THREE.DoubleSide }));
    const back = new THREE.Mesh(g, mat({ ...PREMULTIPLIED, side: THREE.BackSide, depthWrite: false }));
    const pre = new THREE.Mesh(g, mat({ ...PREMULTIPLIED, side: THREE.FrontSide, colorWrite: false }));
    const front = new THREE.Mesh(g, mat({ ...PREMULTIPLIED, side: THREE.FrontSide, depthWrite: false }));
    back.renderOrder = 1;
    pre.renderOrder = 3;
    front.renderOrder = 4;
    const group = new THREE.Group();
    [solid, back, pre, front].forEach((m) => {
      m.frustumCulled = false;
      group.add(m);
    });
    return group;
  }, [mesh]);

  const glassy = (l.glass ?? 0) > 0.001 || (l.fade ?? 1) < 0.999;
  const gone = (l.dissolve ?? 0) > 1 || (l.fade ?? 1) <= 0.002;
  const u: Uniforms = {
    uTime: time,
    uGlass: l.glass ?? 0,
    uGilt: l.gilt ?? 0,
    uVein: l.vein ?? 0,
    uInner: l.inner ?? 0,
    uDissolve: l.dissolve ?? 0,
    uStorm: l.storm ?? 0,
    uBlade: l.blade ?? 0,
    uBladeY: l.bladeY ?? 2,
    uScanZ: l.scanZ ?? 9,
    uScan: l.scan ?? 0,
    uWave: l.wave ?? 0,
    uWaveAmp: l.waveAmp ?? 0,
    uDim: l.dim ?? 1,
    uFade: l.fade ?? 1,
    uBack: 0,
  };
  obj.children.forEach((c, i) => {
    c.visible = !gone && (i === 0 ? !glassy : glassy);
    setNums((c as THREE.Mesh).material as THREE.ShaderMaterial, i === 1 ? { ...u, uBack: 1 } : u);
  });
  return <primitive object={obj} />;
};

export const Hemisphere: React.FC<{ side: Side; look?: CortexLook; small?: boolean }> = ({ side, look = {}, small }) => (
  <Cortex mesh={getHemisphere(side, small ? 6 : 7)} look={look} />
);

export const Hindbrain: React.FC<{ look?: CortexLook }> = ({ look = {} }) => <Cortex mesh={getHindbrain()} look={look} />;

/** Clear cerebrospinal fluid in the shape of the missing hemisphere */
export const FluidHull: React.FC<{ side: Side; gain: number }> = ({ side, gain }) => {
  const { time } = useStage();
  const obj = useObject(() => {
    const h = getHull(side);
    const n = h.position.length / 3;
    const g = new THREE.BufferGeometry();
    attr(g, 'position', h.position, 3);
    attr(g, 'normal', h.normal, 3);
    for (const k of ['crest', 'order', 'callosum']) attr(g, k, new Float32Array(n), 1);
    g.setIndex(new THREE.BufferAttribute(h.index, 1));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: CORTEX_VERT,
        fragmentShader: FLUID_FRAG,
        ...PREMULTIPLIED,
        depthWrite: false,
        side: THREE.FrontSide,
        uniforms: numUniforms(['uTime', 'uGain']),
      })
    );
    m.renderOrder = 4;
    m.frustumCulled = false;
    return m;
  }, [side]);
  setNums(obj.material as THREE.ShaderMaterial, { uTime: time, uGain: gain });
  obj.visible = gain > 0.002;
  return <primitive object={obj} />;
};

// ---------------------------------------------------------------------------
// Bridges + nodes
// ---------------------------------------------------------------------------
function tubeGeometry(t: TubeSet): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // `position` only satisfies three.js; the shader builds the surface from centre + normal * radius
  attr(g, 'position', t.center, 3);
  attr(g, 'center', t.center, 3);
  attr(g, 'normal', t.normal, 3);
  attr(g, 'info', t.info, 3);
  attr(g, 'timing', t.timing, 2);
  g.setIndex(new THREE.BufferAttribute(t.index, 1));
  return g;
}

export const Bridges: React.FC<{
  spec: NetworkSpec;
  /** Growth clock in seconds, compared with spec.starts */
  clock: number;
  gain?: number;
  thick?: number;
  flow?: number;
  tint?: string;
  nodeSize?: number;
  nodeGain?: number;
}> = ({ spec, clock, gain = 1, thick = 1, flow = 1, tint, nodeSize = 0.05, nodeGain = 1 }) => {
  const { time, pxScale } = useStage();
  const obj = useObject(() => {
    const t = getNetwork(spec);
    const tube = new THREE.Mesh(
      tubeGeometry(t),
      new THREE.ShaderMaterial({
        vertexShader: TUBE_VERT,
        fragmentShader: TUBE_FRAG,
        side: THREE.DoubleSide,
        uniforms: { ...numUniforms(['uTime', 'uClock', 'uThick', 'uGain', 'uFlow']), uTint: { value: new THREE.Vector3() } },
      })
    );
    const ng = new THREE.BufferGeometry();
    attr(ng, 'position', t.nodes, 3);
    attr(ng, 'node', t.nodeInfo, 3);
    const nodes = new THREE.Points(
      ng,
      new THREE.ShaderMaterial({
        vertexShader: NODE_VERT,
        fragmentShader: NODE_FRAG,
        ...ADDITIVE,
        uniforms: numUniforms(['uClock', 'uTime', 'uScale', 'uSize', 'uGain']),
      })
    );
    nodes.renderOrder = 2;
    const group = new THREE.Group();
    [tube, nodes].forEach((m) => {
      m.frustumCulled = false;
      group.add(m);
    });
    return group;
  }, [spec.key]);
  const tube = (obj.children[0] as THREE.Mesh).material as THREE.ShaderMaterial;
  const node = (obj.children[1] as THREE.Points).material as THREE.ShaderMaterial;
  setNums(tube, { uTime: time, uClock: clock, uThick: thick, uGain: gain, uFlow: flow });
  if (tint) tube.uniforms.uTint.value.copy(lin(tint));
  else tube.uniforms.uTint.value.set(1.0, 0.51, 0.062);
  setNums(node, { uClock: clock, uTime: time, uScale: pxScale, uSize: nodeSize, uGain: nodeGain * gain });
  obj.visible = gain > 0.001;
  return <primitive object={obj} />;
};

export const Arcs: React.FC<{ side: Side; spread: number; gain: number; count?: number; seed?: number }> = ({
  side,
  spread,
  gain,
  count = 110,
  seed = 911,
}) => {
  const { time } = useStage();
  const obj = useObject(() => {
    const m = new THREE.Mesh(
      tubeGeometry(getArcs(side, count, seed)),
      new THREE.ShaderMaterial({
        vertexShader: ARC_VERT,
        fragmentShader: ARC_FRAG,
        ...ADDITIVE,
        uniforms: numUniforms(['uTime', 'uSpread', 'uGain']),
      })
    );
    m.frustumCulled = false;
    m.renderOrder = 5;
    return m;
  }, [side, count, seed]);
  setNums(obj.material as THREE.ShaderMaterial, { uTime: time, uSpread: spread, uGain: gain });
  obj.visible = gain > 0.001;
  return <primitive object={obj} />;
};

// ---------------------------------------------------------------------------
// Dust
// ---------------------------------------------------------------------------
export const Shatter: React.FC<{
  side: Side;
  age: number;
  span?: number;
  power?: number;
  linger?: number;
  hollow?: number;
  size?: number;
  gain?: number;
  focus?: number;
  dof?: number;
  count?: number;
}> = ({ side, age, span = 0.8, power = 1, linger = 2.2, hollow = 0, size = 0.016, gain = 1, focus = 5, dof = 0.5, count = 6500 }) => {
  const { time, pxScale } = useStage();
  const obj = useObject(() => {
    const s = getShatter(side, count);
    const g = new THREE.BufferGeometry();
    attr(g, 'position', s.position, 3);
    attr(g, 'normal', s.normal, 3);
    attr(g, 'order', s.order, 1);
    attr(g, 'rnd', s.rand, 3);
    const p = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: SHATTER_VERT,
        fragmentShader: DUST_FRAG,
        ...ADDITIVE,
        uniforms: numUniforms([
          'uTime', 'uAge', 'uSpan', 'uPower', 'uLinger', 'uHollow', 'uScale', 'uSize', 'uFocus', 'uDof', 'uSide', 'uGain',
        ]),
      })
    );
    p.frustumCulled = false;
    p.renderOrder = 6;
    return p;
  }, [side, count]);
  setNums(obj.material as THREE.ShaderMaterial, {
    uTime: time, uAge: age, uSpan: span, uPower: power, uLinger: linger, uHollow: hollow, uScale: pxScale,
    uSize: size, uFocus: focus, uDof: dof, uSide: side, uGain: gain,
  });
  obj.visible = gain > 0.001 && (age > 0 || hollow > 0);
  return <primitive object={obj} />;
};

export const Motes: React.FC<{ count?: number; size?: number; gain?: number; focus?: number; dof?: number; seed?: number }> = ({
  count = 260,
  size = 0.014,
  gain = 0.8,
  focus = 5,
  dof = 0.7,
  seed = 5150,
}) => {
  const { time, pxScale } = useStage();
  const obj = useObject(() => {
    const rng = makeRng(seed);
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos.set([(rng() - 0.5) * 4.6, (rng() - 0.5) * 4, (rng() - 0.5) * 5.5], i * 3);
      rnd.set([rng(), rng(), rng()], i * 3);
    }
    const g = new THREE.BufferGeometry();
    attr(g, 'position', pos, 3);
    attr(g, 'rnd', rnd, 3);
    const p = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: MOTE_VERT,
        fragmentShader: DUST_FRAG,
        ...ADDITIVE,
        uniforms: numUniforms(['uTime', 'uScale', 'uSize', 'uFocus', 'uDof', 'uGain']),
      })
    );
    p.frustumCulled = false;
    p.renderOrder = 7;
    return p;
  }, [count, seed]);
  setNums(obj.material as THREE.ShaderMaterial, { uTime: time, uScale: pxScale, uSize: size, uFocus: focus, uDof: dof, uGain: gain });
  return <primitive object={obj} />;
};

// ---------------------------------------------------------------------------
// Light plane, scanner, slices, telemetry
// ---------------------------------------------------------------------------
/** The golden plane that slices down the midline (lies in the brain's own x = 0 plane) */
export const LightBlade: React.FC<{ front: number; gain: number }> = ({ front, gain }) => {
  const { time } = useStage();
  const obj = useObject(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 2.3).rotateY(Math.PI / 2),
      new THREE.ShaderMaterial({
        vertexShader: EMIT_VERT,
        fragmentShader: BLADE_FRAG,
        ...ADDITIVE,
        side: THREE.DoubleSide,
        uniforms: numUniforms(['uTime', 'uFront', 'uGain']),
      })
    );
    m.position.set(0, 0.2, 0);
    m.renderOrder = 6;
    m.frustumCulled = false;
    return m;
  }, []);
  setNums(obj.material as THREE.ShaderMaterial, { uTime: time, uFront: front, uGain: gain });
  obj.visible = gain > 0.001;
  return <primitive object={obj} />;
};

/** Translucent fMRI light-ring; its axis runs front to back through the brain */
export const ScannerRing: React.FC<{ z: number; x?: number; radius?: number; fade?: number; tilt?: number }> = ({
  z,
  x = 0,
  radius = 0.86,
  fade = 1,
  tilt = 0,
}) => {
  const { time } = useStage();
  const obj = useObject(() => {
    const ring = new THREE.Mesh(
      // Rounded-rectangle bore: a flattened torus reads as a machined scanner housing
      new THREE.TorusGeometry(1, 0.085, 28, 200).scale(1, 1, 1.7),
      new THREE.ShaderMaterial({
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        ...PREMULTIPLIED,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: numUniforms(['uTime', 'uFade']),
      })
    );
    ring.renderOrder = 5;
    ring.frustumCulled = false;
    return ring;
  }, []);
  setNums(obj.material as THREE.ShaderMaterial, { uTime: time, uFade: fade });
  obj.position.set(x, 0.05, z);
  obj.scale.setScalar(radius);
  obj.rotation.set(0, 0, tilt);
  obj.visible = fade > 0.002;
  return <primitive object={obj} />;
};

export const TelemetryArc: React.FC<{
  radius: number;
  width?: number;
  from?: number;
  sweep: number;
  ticks?: number;
  gain: number;
  tint: string;
  position?: Vec3;
  rotation?: Vec3;
}> = ({ radius, width = 0.008, from = 0, sweep, ticks = 0, gain, tint, position = [0, 0, 0], rotation = [0, 0, 0] }) => {
  const obj = useObject(() => {
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: EMIT_VERT,
        fragmentShader: ARCBAND_FRAG,
        ...ADDITIVE,
        side: THREE.DoubleSide,
        uniforms: { ...numUniforms(['uGain', 'uFrom', 'uSweep', 'uTicks']), uTint: { value: new THREE.Vector3() } },
      })
    );
    // Flat ring whose u coordinate runs around the circle
    const N = 240;
    const p: number[] = [];
    const uv: number[] = [];
    const ix: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      for (const r of [radius - width / 2, radius + width / 2]) {
        p.push(Math.cos(a) * r, Math.sin(a) * r, 0);
        uv.push(i / N, r > radius ? 1 : 0);
      }
      if (i < N) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    attr(m.geometry, 'position', new Float32Array(p), 3);
    attr(m.geometry, 'uv', new Float32Array(uv), 2);
    m.geometry.setIndex(ix);
    m.renderOrder = 6;
    m.frustumCulled = false;
    return m;
  }, [radius, width]);
  const mat = obj.material as THREE.ShaderMaterial;
  setNums(mat, { uGain: gain, uFrom: from, uSweep: sweep, uTicks: ticks });
  mat.uniforms.uTint.value.copy(lin(tint));
  obj.position.set(...position);
  obj.rotation.set(...rotation);
  obj.visible = gain > 0.002;
  return <primitive object={obj} />;
};

export const BrainSlice: React.FC<{
  side: Side;
  /** Depth the slice was cut at */
  cut: number;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number;
  opacity: number;
  flash?: number;
}> = ({ side, cut, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, opacity, flash = 0 }) => {
  const { time } = useStage();
  const obj = useObject(() => {
    const s = getSlice(side, cut);
    const g = new THREE.BufferGeometry();
    attr(g, 'position', s.position, 3);
    attr(g, 'radial', s.radial, 1);
    g.setIndex(new THREE.BufferAttribute(s.index, 1));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: SLICE_VERT,
        fragmentShader: SLICE_FRAG,
        ...PREMULTIPLIED,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: numUniforms(['uOpacity', 'uFlash', 'uSeed', 'uTime']),
      })
    );
    m.renderOrder = 5;
    m.frustumCulled = false;
    return m;
  }, [side, cut]);
  setNums(obj.material as THREE.ShaderMaterial, { uOpacity: opacity, uFlash: flash, uSeed: cut * 4 + 2, uTime: time });
  obj.position.set(...position);
  obj.rotation.set(...rotation);
  obj.scale.setScalar(scale);
  obj.visible = opacity > 0.002;
  return <primitive object={obj} />;
};
