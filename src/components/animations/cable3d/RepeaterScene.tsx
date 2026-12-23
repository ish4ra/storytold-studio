import React, { useMemo } from 'react';
import * as THREE from 'three';
import { easeInOutSine, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { dunes, Fibers, Glows, MarineSnow, MAT, Seabed, SweptMaterial } from './CableParts';
import type { SeabedSpec } from './CableParts';
import { CableStage } from './CableStage';
import { CUES } from './cues';
import { merge, rod, sweep, turned, yarnJacket } from './geometry';
import { CYAN, FIBER_WHITE, GEL_FRAG, lin, LOCAL_VERT, PULSE } from './shaders';
import { ring, SceneProps, useClock } from './util';

const C = CUES.repeater;
const LINE_Y = 0.52;
const SPAN = 19;
const REPEATERS = [0, 1, 2, 3];
const smooth = (x: number, a: number, b: number) => {
  const k = range(x, a, b);
  return k * k * (3 - 2 * k);
};
const lineZ = (x: number) => smooth(x, 7, 30) * 2.6 * Math.sin((x - 7) * 0.105) * (1 + 0.012 * x);
const floorY = (x: number, z: number) => dunes(x + 40, z, 0.9) * (0.12 + 0.88 * smooth(Math.abs(z - lineZ(x)), 0.8, 6)) * 0.9;
const lineY = (x: number) => LINE_Y + (floorY(x, lineZ(x)) + 0.1 - LINE_Y) * Math.max(smooth(x, 5.6, 9), 0) * (1 - 0) ;
const bed: SeabedSpec = { cableZ: lineZ, cableLift: 0.1, cableY: lineY, range: [-16, 88], halfWidth: 34, height: floorY, nodules: 1100, seed: 29 };
const R_LINE = 0.125;

/** Light travelling inside the jacket: strong at the shore end, fading with distance, reborn at the repeater */
const LIGHT = /* glsl */ `
uniform float uTime, uAmp, uFlash;
uniform vec3 uGlow, uHot;
varying float vX;
varying float vAcross;
${PULSE}
vec3 traffic(float x) {
  float before = exp(-max(0.0, x + 14.0) * 0.17);
  float after = mix(0.10, 1.0, uAmp) * exp(-mod(max(0.0, x - 4.0), ${SPAN.toFixed(1)}) * 0.085);
  float g = x < 2.0 ? before : after;
  float p = 0.0;
  for (int i = 0; i < 3; i++) p += packet(x, uTime, 0.15, 1.5, float(i) * 0.31);
  return (uGlow * (0.35 + 3.4 * p) + uHot * 2.2 * p * vAcross) * g + uHot * uFlash * 2.0 * exp(-abs(x - 4.6) * 0.5) * step(2.0, x);
}`;

function lightPiped(m: THREE.MeshStandardMaterial, u: Record<string, THREE.IUniform>, strength: number): THREE.MeshStandardMaterial {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vX;\nvarying float vAcross;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvX = (modelMatrix * vec4(position, 1.0)).x;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec3 vn = normalize(normalMatrix * objectNormal); vAcross = pow(abs(dot(vn, normalize(-mvPosition.xyz))), 3.0); }');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIGHT}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += traffic(vX) * ${strength.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `cable3d-light-${strength}`;
  return m;
}

interface Unit {
  group: THREE.Group;
  glass: THREE.ShaderMaterial;
}
/** Titanium housing, x from 0 to 5.4, line entering at both ends through ribbed bend limiters */
function buildRepeater(): Unit {
  const group = new THREE.Group();
  const ti = MAT.titanium();
  ti.bumpScale = 0.18;
  const darkTi = new THREE.MeshStandardMaterial({ color: '#3b464c', metalness: 1, roughness: 0.4 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#0c1114', metalness: 0, roughness: 0.5 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = m !== glass;
    group.add(mesh);
  };
  const glass = new THREE.ShaderMaterial({
    vertexShader: LOCAL_VERT,
    fragmentShader: GEL_FRAG,
    uniforms: { uTime: { value: 0 }, uFreq: { value: 0.2 }, uSpeed: { value: 1.5 }, uGlow: { value: 0.4 }, uCyan: { value: lin(CYAN) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Bend limiters: overlapping conical ribs shrinking toward the line
  const limiter: [number, number][] = [[0, 0.13]];
  for (let i = 0; i < 9; i++) {
    const x = 0.02 + i * 0.125;
    const r = 0.165 + 0.0225 * i;
    limiter.push([x, r], [x + 0.085, r + 0.035], [x + 0.095, r + 0.01], [x + 0.125, r + 0.005]);
  }
  add(turned(limiter, 72), rubber);
  const tail = turned(limiter, 72);
  tail.rotateY(Math.PI);
  tail.translate(5.4, 0, 0);
  add(tail, rubber);
  // Pressure housing: coupling bell, body, grooves
  const R = 0.5;
  const end: [number, number][] = [
    [1.08, 0.2], [1.1, 0.34], [1.16, 0.39], [1.36, 0.42], [1.42, 0.46], [1.46, R], [1.62, R], [1.635, R - 0.035], [1.675, R - 0.035], [1.69, R],
    [1.98, R], [2.0, R + 0.045], [2.16, R + 0.045], [2.18, R - 0.02], [2.18, 0.2],
  ];
  add(turned(end, 128), ti);
  const far = turned(end, 128);
  far.rotateY(Math.PI);
  far.translate(5.4, 0, 0);
  add(far, ti);
  // Sapphire amplifier window with tie bars
  add(turned([[2.14, R - 0.055], [3.26, R - 0.055]], 96), glass);
  const bars: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    bars.push(rod([2.1, Math.cos(a) * R, Math.sin(a) * R], [3.3, Math.cos(a) * R, Math.sin(a) * R], 0.036, 14));
  }
  add(merge(bars), ti);
  const bolts: THREE.BufferGeometry[] = [];
  for (const x of [1.98, 3.42]) for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const d = x < 2.7 ? -0.035 : 0.035;
    bolts.push(rod([x, Math.cos(a) * (R + 0.015), Math.sin(a) * (R + 0.015)], [x + d, Math.cos(a) * (R + 0.015), Math.sin(a) * (R + 0.015)], 0.026, 6));
  }
  add(merge(bolts), darkTi);
  add(turned([[2.1, 0.05], [2.1, 0.13], [3.3, 0.13], [3.3, 0.05]], 32), darkTi);
  return { group, glass };
}

const System: React.FC<{ t: number; amp: number; flash: number }> = ({ t, amp, flash }) => {
  const sys = useMemo(() => {
    const u = {
      uTime: { value: 0 },
      uAmp: { value: 0 },
      uFlash: { value: 0 },
      uGlow: { value: lin(CYAN) },
      uHot: { value: lin(FIBER_WHITE) },
    };
    const group = new THREE.Group();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = y;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      return mesh;
    };
    // Armored shore-end cable up to x = -5.4
    const jacket = MAT.jacket();
    const thick = yarnJacket(0.46, 0.2, 13, '#141c20', '#d4600f');
    const handover = add(thick, lightPiped(jacket, u, 0.16), LINE_Y);
    handover.position.x = -5.4;
    // Transition: steel collar, tapered moulded boot
    const collar: [number, number][] = [[-5.55, 0.46], [-5.54, 0.53], [-5.5, 0.55], [-5.12, 0.55], [-5.08, 0.53], [-5.07, 0.44], [-4.98, 0.44], [-4.97, 0.5], [-4.8, 0.5], [-4.78, 0.42]];
    const collarMat: SweptMaterial = MAT.titanium();
    add(turned(collar, 112), collarMat, LINE_Y);
    const boot: [number, number][] = [[-4.8, 0.44]];
    for (let i = 0; i < 12; i++) {
      const x = -4.78 + i * 0.13;
      const r = lerp(0.42, 0.155, Math.pow(i / 11, 0.8));
      boot.push([x, r], [x + 0.095, r - 0.01], [x + 0.1, r - 0.045], [x + 0.125, r - 0.05]);
    }
    boot.push([-3.2, R_LINE]);
    add(turned(boot, 96), new THREE.MeshStandardMaterial({ color: '#0e1417', roughness: 0.46 }), LINE_Y);
    // Garden-hose-thin line, running on past the horizon
    const line = MAT.black();
    line.color.set('#1b262b');
    const path = (a: number, b: number) => (k: number): Vec3 => {
      const x = lerp(a, b, k);
      return [x, lineY(x), lineZ(x)];
    };
    const lit = lightPiped(line, u, 0.85);
    add(sweep(path(-3.6, 0.3), { radius: R_LINE, segs: 40, radial: 24 }), lit);
    add(sweep(path(5.1, 84), { radius: R_LINE, segs: 640, radial: 18 }), lit);
    const units = REPEATERS.map((i) => {
      const r = buildRepeater();
      const x = i * SPAN;
      r.group.position.set(x, lineY(x + 2.7), lineZ(x + 2.7));
      if (i) {
        r.group.position.set(x, lineY(x), lineZ(x));
        r.group.rotation.order = 'YZX';
        r.group.rotation.y = -Math.atan2(lineZ(x + 5.4) - lineZ(x), 5.4);
        r.group.rotation.z = Math.atan2(lineY(x + 5.4) - lineY(x), 5.4);
        r.group.position.y += 0.18;
      }
      group.add(r.group);
      return r;
    });
    return { group, u, units, collarMat };
  }, []);
  sys.u.uTime.value = t;
  sys.u.uAmp.value = amp;
  sys.u.uFlash.value = flash;
  sys.units.forEach((r, i) => {
    r.glass.uniforms.uTime.value = t;
    // Down the line each repeater answers a moment later
    r.glass.uniforms.uGlow.value = 0.35 + 1.1 * amp + (i ? 5 : 2.2) * (i ? ring(t, C.amplify + 0.55 * i, 1.3) : flash);
  });
  const s = sys.collarMat.userData.sweep;
  s.x.value = -5.1;
  s.gain.value = 1.4 * ring(t, C.handover, 4);
  s.color.value.set('#8fe9fb');
  return <primitive object={sys.group} />;
};

export const Cable3DAbyssRepeater: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const amp = range(t, C.amplify, C.amplify + 0.25);
  const flash = ring(t, C.amplify, 2.2) + 0.35 * amp * Math.pow(0.5 + 0.5 * Math.sin((t - C.amplify) * 4.2), 6);
  const glide = easeInOutSine(range(t, 0.25, 3.3));
  const rise = easeInOutSine(range(t, 4.0, dur + 0.3));
  const mix3 = (a: Vec3, b: Vec3, c: Vec3): Vec3 => [0, 1, 2].map((i) => lerp(lerp(a[i], b[i], glide), c[i], rise)) as Vec3;
  const camera: CameraState = {
    position: mix3([-8.2, 1.7, 3.3], [-0.9, 1.75, 4.3], [-4.6, 4.3, 5.4]),
    target: mix3([-4.4, 0.45, 0], [2.7, 0.42, 0], [9.5, -0.6, 0.6]),
    fov: 40,
    roll: lerp(lerp(-0.1, -0.2, glide), 0, rise),
  };
  const dist = Math.hypot(camera.position[0] - 2.7, camera.position[1] - 0.5, camera.position[2]);
  const front = t < C.amplify ? 0 : (t - C.amplify) * 34;
  return (
    <CableStage
      camera={camera}
      env={0.62}
      fog={0.03}
      fogColor="#010608"
      lens={{ focus: lerp(4.6, dist, glide), aperture: lerp(8, 4, rise) }}
      bloom={0.62}
      exposure={1.1}
      water={{ top: '#010507', bottom: '#010507', haze: '#0a6078', hazeGain: 0.05, hazePos: [0.6, 0.66], hazeSize: 0.5 }}
    >
      <spotLight position={[1, 7, 6]} target-position={[2.4, 0.4, 0]} intensity={190} angle={0.62} penumbra={0.9} decay={2} color="#d3efff" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} shadow-normalBias={0.02} />
      <spotLight position={[-7, 5.5, 4.5]} target-position={[-5, 0.4, 0]} intensity={80} angle={0.6} penumbra={0.9} decay={2} color="#d3efff" />
      <directionalLight position={[3, 2, -7]} intensity={0.9} color="#12a9cc" />
      <pointLight position={[2.7, 0.55, 0.9]} intensity={9 * flash + 1.2 * amp} decay={1.8} color="#22d3ee" />
      <Seabed
        spec={bed}
        look={{ glow: 0.55 + 0.75 * amp, ambient: 0.3, fog: 0.04, width: 0.95, freq: 0.15, speed: 1.5, fogColor: '#010608', lamp: [0.5, 5.5, 5, 0.75], lampFall: 0.022, pulse: [front + 3, t < C.amplify ? 0 : 1.1 * Math.exp(-(t - C.amplify) * 0.55), 4] }}
      />
      <System t={t} amp={amp} flash={flash} />
      <group position={[2.12, LINE_Y, 0]}>
        <Fibers
          build={() => [
            {
              // Erbium-doped amplifier coil inside the window
              radius: 0.03,
              segs: 900,
              path: (k: number): Vec3 => {
                const a = k * Math.PI * 2 * 11;
                const r = 0.27 + 0.03 * Math.sin(k * 40);
                return [0.08 + k * 0.99, Math.cos(a) * r, Math.sin(a) * r];
              },
            },
          ]}
          look={{ freq: 0.16, speed: 2.4, idle: 0.5 + 1.1 * amp + 1.6 * flash, gain: 0.35 + 0.8 * amp }}
          radial={10}
        />
      </group>
      <Glows
        items={[
          { pos: [2.7, LINE_Y, 0.2], size: 4.4, gain: 0.42 * flash + 0.05 * amp },
          ...REPEATERS.slice(1).map((i) => ({
            pos: [i * SPAN + 2.7, lineY(i * SPAN + 2.7) + 0.3, lineZ(i * SPAN + 2.7)] as Vec3,
            size: 5 + i,
            gain: 0.16 * amp + 0.9 * ring(t, C.amplify + 0.55 * i, 1.4),
          })),
        ]}
      />
      <MarineSnow center={[3, 2.4, 0]} box={[22, 8, 16]} count={1500} size={0.016} gain={1.2} drift={[0.04, -0.07, 0.02]} fog={0.05} />
    </CableStage>
  );
};
