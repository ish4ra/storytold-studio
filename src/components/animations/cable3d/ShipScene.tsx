import React, { useMemo } from 'react';
import * as THREE from 'three';
import { easeInOutSine, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { Fibers, Glows, MarineSnow } from './CableParts';
import type { FiberPath } from './CableParts';
import { CableStage, useStage } from './CableStage';
import { CUES } from './cues';
import { buildShip, DRUM, DRUM_R, SHEAVE, SHEAVE_R } from './Ship';
import { CYAN, FIBER_WHITE, lin, NOISE } from './shaders';
import { SceneProps, useClock } from './util';

const PAY_OUT = 1.7; // units of cable per second
const FLOOR = -120;

/** Off the drum crown, over the stern sheave, then a long catenary into the dark */
const PAY: THREE.CurvePath<THREE.Vector3> = (() => {
  const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  const path = new THREE.CurvePath<THREE.Vector3>();
  const top = v(SHEAVE[0] + 0.05, SHEAVE[1] + SHEAVE_R);
  // Up the far side of the drum, lifting off where the line to the sheave is tangent
  const R = DRUM_R + 0.05;
  const off = Math.PI / 2 + Math.atan2(DRUM[1] + R - top.y, DRUM[0] - top.x);
  const on = (k: number) => {
    const a = off - (1 - k) * Math.PI;
    return new THREE.Vector3(DRUM[0] + Math.cos(a) * R, DRUM[1] + Math.sin(a) * R, 0.12 * (1 - k));
  };
  for (let i = 0; i < 24; i++) path.add(new THREE.LineCurve3(on(i / 24), on((i + 1) / 24)));
  path.add(new THREE.LineCurve3(on(1), top));
  const side = v(SHEAVE[0] - SHEAVE_R, SHEAVE[1] - 0.12);
  path.add(new THREE.QuadraticBezierCurve3(top, v(SHEAVE[0] - SHEAVE_R + 0.02, SHEAVE[1] + SHEAVE_R - 0.02), side));
  path.add(new THREE.CubicBezierCurve3(side, v(side.x - 0.15, side.y - 6), v(-15.6, -34), v(-19, FLOOR)));
  return path;
})();
const payout = (): FiberPath[] => [{ radius: 0.085, segs: 700, path: (u) => PAY.getPointAt(Math.min(1, u * u * 0.6 + u * 0.4)).toArray() as Vec3 }];

const SEA = /* glsl */ `
float swell(vec2 p, float t) {
  return 0.30 * sin(p.x * 0.23 + p.y * 0.10 + t * 0.95) + 0.19 * sin(p.x * 0.13 - p.y * 0.31 + t * 0.8 + 1.7)
       + 0.085 * sin(p.x * 0.61 + p.y * 0.47 + t * 1.5) + 0.05 * sin(-p.x * 0.8 + p.y * 1.05 + t * 1.9);
}`;
const swell = (x: number, z: number, t: number) =>
  0.3 * Math.sin(x * 0.23 + z * 0.1 + t * 0.95) + 0.19 * Math.sin(x * 0.13 - z * 0.31 + t * 0.8 + 1.7) + 0.085 * Math.sin(x * 0.61 + z * 0.47 + t * 1.5);
const SEA_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vW;
varying float vDist;
${SEA}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.y += swell(w.xz, uTime);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const SEA_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uCyan;
uniform vec3 uWarm;
uniform vec3 uLamp;
varying vec3 vW;
varying float vDist;
${NOISE}
${SEA}
float detail(vec2 p) {
  return swell(p, uTime) + 0.10 * fbm(p * 0.9 + vec2(uTime * 0.35, uTime * 0.2)) + 0.035 * fbm(p * 3.1 - vec2(uTime * 0.5, 0.0));
}
void main() {
  float e = 0.03 + max(vDist, 0.0) * 0.004;
  float h = detail(vW.xz);
  vec3 n = normalize(vec3(h - detail(vW.xz + vec2(e, 0.0)), e, h - detail(vW.xz + vec2(0.0, e))));
  vec3 v = normalize(cameraPosition - vW);
  if (cameraPosition.y > vW.y) {
    float f = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    vec3 r = reflect(-v, n);
    vec3 sky = mix(vec3(0.010, 0.036, 0.050), vec3(0.002, 0.007, 0.011), clamp(r.y * 1.4, 0.0, 1.0));
    vec3 c = vec3(0.0008, 0.006, 0.009) + sky * f;
    // Moon glitter and the long warm reflection of the deck floods
    c += vec3(0.5, 0.8, 0.95) * pow(max(dot(r, normalize(vec3(0.55, 0.42, -0.72))), 0.0), 90.0) * 1.3;
    vec3 L = uLamp - vW;
    float ld = length(L);
    c += uWarm * (pow(max(dot(r, L / ld), 0.0), 60.0) * 9.0 + 0.10 * max(dot(n, L / ld), 0.0)) / (1.0 + 0.02 * ld * ld);
    float crest = smoothstep(0.42, 0.62, h + 0.2 * fbm(vW.xz * 2.0));
    c += vec3(0.05, 0.11, 0.13) * crest * smoothstep(0.55, 0.75, fbm(vW.xz * 5.0));
    // Wash along the hull and where the line cuts in
    float d = length(vW.xz - vec2(-14.7, 0.0));
    c += vec3(0.32, 0.55, 0.6) * exp(-d * d * 1.3) * (0.3 + 0.9 * fbm(vW.xz * 6.0 - uTime));
    c = mix(vec3(0.003, 0.013, 0.018), c, exp(-max(vDist, 0.0) * 0.017));
    gl_FragColor = vec4(c, 1.0);
  } else {
    // Seen from below: a rippling ceiling, brightest where the ship's lights fall in
    float up = max(dot(-v, vec3(0.0, 1.0, 0.0)), 0.0);
    float net = pow(1.0 - abs(2.0 * fbm(vW.xz * 0.8 + n.xz * 1.5 + uTime * 0.1) - 0.95), 5.0);
    float d = length(vW.xz - vec2(-12.0, 0.0));
    vec3 c = uCyan * (0.05 + 0.10 * up + 0.35 * net * exp(-d * 0.07)) + uWarm * 0.25 * net * exp(-d * d * 0.012);
    // Broken water and spilled light where the line comes through
    float hole = length(vW.xz - vec2(-14.6, 0.0));
    c += (vec3(0.30, 0.62, 0.70) * (0.35 + 1.1 * fbm(vW.xz * 5.0 - uTime)) * exp(-hole * hole * 2.2) + uCyan * 0.35 * exp(-hole * 0.9));
    c = mix(vec3(0.002, 0.018, 0.026), c, exp(-max(vDist, 0.0) * 0.045));
    gl_FragColor = vec4(c, 1.0);
  }
}`;

const Sea: React.FC = () => {
  const { time } = useStage();
  const mesh = useMemo(() => {
    const g = new THREE.PlaneGeometry(190, 190, 260, 260);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: SEA_VERT,
        fragmentShader: SEA_FRAG,
        uniforms: { uTime: { value: 0 }, uCyan: { value: lin(CYAN) }, uWarm: { value: lin('#ffab5e') }, uLamp: { value: new THREE.Vector3(-9, 5.6, 1) } },
        side: THREE.DoubleSide,
      })
    );
    m.frustumCulled = false;
    return m;
  }, []);
  (mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
  return <primitive object={mesh} />;
};

/** Horizontal sheets of suspended particulate, with a fine sounding ring where the cable passes through */
const STRATA = [-9, -17, -26, -36, -47, -59, -72, -86];
const STRATA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform float uHot;
uniform vec3 uCyan;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = (vUv - 0.5) * 60.0;
  float r = length(p);
  float w = fbm(p * 0.22 + uTime * 0.03);
  float sheet = smoothstep(0.42, 0.75, w) * exp(-r * r * 0.004) * 0.05;
  float a = atan(p.y, p.x) / 6.28318 + 0.5;
  float ring = exp(-pow((r - 3.0) / 0.018, 2.0));
  float tick = step(0.80, fract(a * 72.0)) * smoothstep(3.0, 3.05, r) * (1.0 - smoothstep(3.22, 3.27, r));
  gl_FragColor = vec4(uCyan * (sheet * 1.4 + (ring + 0.3 * tick) * (0.12 + 0.75 * uHot)) * uGain, 1.0);
}`;
const Strata: React.FC<{ camY: number; gain: number }> = ({ camY, gain }) => {
  const { time } = useStage();
  const sheets = useMemo(
    () =>
      STRATA.map((y) => {
        const g = new THREE.PlaneGeometry(60, 60);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: STRATA_FRAG,
            uniforms: { uTime: { value: 0 }, uGain: { value: 0 }, uHot: { value: 0 }, uCyan: { value: lin(CYAN) } },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          })
        );
        const x = PAY.getPointAt(1).x * 0 + cableX(y);
        m.position.set(x, y, 0);
        m.renderOrder = 5;
        return m;
      }),
    []
  );
  sheets.forEach((m, i) => {
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    const d = camY - STRATA[i];
    u.uTime.value = time + i * 9;
    u.uGain.value = gain * Math.exp(-Math.max(0, d) * 0.035) * Math.exp(-Math.max(0, -d) * 0.09);
    u.uHot.value = Math.exp(-Math.pow((d - 4) / 4, 2));
  });
  return <>{sheets.map((m, i) => <primitive key={i} object={m} />)}</>;
};

/** x of the paid-out cable at depth y */
const DEPTH_X: [number, number][] = Array.from({ length: 240 }, (_, i) => {
  const p = PAY.getPointAt(0.05 + 0.95 * (i / 239));
  return [p.y, p.x];
});
function cableX(y: number): number {
  for (let i = 1; i < DEPTH_X.length; i++) if (DEPTH_X[i][0] <= y) return DEPTH_X[i][1];
  return DEPTH_X[DEPTH_X.length - 1][1];
}

/** Rush of foam and bubbles the instant the lens breaks the surface */
const FOAM_FRAG = /* glsl */ `
uniform float uT;
uniform float uAspect;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = vUv * vec2(uAspect, 1.0);
  float line = 1.25 * uT - 0.1;                      // waterline climbs the lens
  float edge = line + 0.05 * sin(p.x * 9.0 + uT * 7.0) + 0.09 * (fbm(p * 5.0 + uT * 2.0) - 0.5);
  float under = smoothstep(0.02, -0.02, vUv.y - edge);
  float band = exp(-pow((vUv.y - edge) / 0.05, 2.0));
  float churn = fbm(vec2(p.x * 7.0, p.y * 4.0 + uT * 5.0));
  float fade = 1.0 - smoothstep(0.75, 1.6, uT);
  float a = clamp(band * (0.5 + churn) + under * smoothstep(0.35, 0.85, churn) * 0.75 * fade, 0.0, 1.0) * smoothstep(0.0, 0.05, uT) * fade;
  gl_FragColor = vec4(mix(vec3(0.004, 0.05, 0.07), vec3(0.30, 0.62, 0.70), churn * band + 0.18 * churn), a);
}`;
const Foam: React.FC<{ k: number }> = ({ k }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: FOAM_FRAG,
        uniforms: { uT: { value: 0 }, uAspect: { value: 0.5625 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );
    m.frustumCulled = false;
    m.renderOrder = 100;
    return m;
  }, []);
  (mesh.material as THREE.ShaderMaterial).uniforms.uT.value = k;
  mesh.visible = k > 0 && k < 1.6;
  return <primitive object={mesh} />;
};

const Vessel: React.FC<{ t: number }> = ({ t }) => {
  const ship = useMemo(buildShip, []);
  const heave = swell(-4, 0, t);
  ship.group.position.y = heave * 0.35;
  ship.group.rotation.set(0.02 * Math.sin(t * 0.9), 0, 0.012 * Math.sin(t * 0.8 + 1));
  // Ratcheting start on the cue, then steady pay-out
  const run = PAY_OUT * Math.max(0, t - CUES.ship.ratchet + 0.25 * range(t, 0, CUES.ship.ratchet));
  ship.drum.rotation.z = run / DRUM_R;
  ship.sheave.rotation.z = run / SHEAVE_R;
  return (
    <>
      <primitive object={ship.group} />
      <Glows items={ship.lamps.map((l) => ({ pos: l.pos, size: l.size, gain: 0.9, color: l.warm ? lin('#ffb469') : lin('#ff5a3c') }))} />
    </>
  );
};

export const Cable3DShipSpool: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const hit = CUES.ship.waterline;
  const wet = t >= hit;
  // Above: the lit stern fills the frame, then ride the cable over the sheave and down
  const push = easeInOutSine(range(t, 0, 1.9));
  const dive = Math.pow(range(t, 1.25, hit), 2.1);
  // Below: fall along the cable, looking back up at the hull, then into the abyss
  const fall = Math.pow(range(t, hit, dur + 0.5), 1.7);
  const y = wet ? lerp(-1.3, -62, fall) : lerp(lerp(7.4, 5.6, push), -0.1, dive);
  const cx = cableX(Math.min(-1, y - 4));
  const above: CameraState = {
    position: [lerp(lerp(-29, -22.5, push), -20.5, dive), y, lerp(lerp(10.5, 7.2, push), 3.4, dive)],
    target: [lerp(lerp(-6.5, -9, push), -14.2, dive), lerp(lerp(4.6, 3.9, push), 0.3, dive), lerp(-0.4, 0, push)],
    fov: 44,
  };
  const look = easeInOutSine(range(t, hit + 0.45, dur - 1.9));
  const spin = 0.55 + 1.0 * range(t, hit, dur);
  const rad = lerp(12.5, 6.4, easeInOutSine(range(t, hit, hit + 2.2)));
  const below: CameraState = {
    position: [cx - rad * Math.cos(spin) - 0.8, y - 3.2 * (1 - range(t, hit + 0.8, hit + 2.6)), rad * Math.sin(spin)],
    target: [cx + lerp(4.5, 0, look), y + lerp(4.2, -9, look), 0],
    fov: 50,
  };
  const depth = range(-y, 0, 50);
  return (
    <CableStage
      camera={wet ? below : above}
      env={wet ? 0.15 : 0.5}
      fog={wet ? 0.045 : 0.012}
      fogColor={wet ? '#021a22' : '#020b0f'}
      bloom={0.6}
      exposure={1.12}
      lens={{ focus: wet ? 8 : lerp(17, 8, dive), aperture: wet ? 0 : 4 }}
      water={
        wet
          ? { top: `#${new THREE.Color('#0a4a5c').lerp(new THREE.Color('#010a0e'), depth).getHexString()}`, bottom: '#010507', haze: '#0b7d9c', hazeGain: lerp(0.35, 0.05, depth), hazePos: [0.5, 0.95], hazeSize: 0.7, rays: lerp(0.8, 0, range(depth, 0, 0.5)) }
          : { top: '#010406', bottom: '#04151b', haze: '#0d5468', hazeGain: 0.22, hazePos: [0.75, 0.62], hazeSize: 0.5 }
      }
    >
      <directionalLight position={[14, 12, -18]} intensity={wet ? 0.2 : 1.1} color="#a9dcf0" />
      {wet ? (
        <>
          <pointLight position={[-15.2, -3.4, 2.4]} intensity={46} decay={1.8} color="#22c4e6" />
          <pointLight position={[-7, -6, 6]} intensity={26} decay={1.6} color="#0f8fb0" />
        </>
      ) : (
        <>
          <spotLight position={[-3.4, 7.2, 3.2]} target-position={DRUM} intensity={170} angle={0.75} penumbra={0.7} decay={2} color="#ffc489" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} shadow-normalBias={0.03} />
          <pointLight position={[-14.5, 6.2, 3.4]} intensity={38} decay={2} color="#ffdcb0" />
          <pointLight position={[-15.5, 1.2, 2.2]} intensity={9} decay={2} color="#16c1e6" />
        </>
      )}
      <Sea />
      <Vessel t={t} />
      <Fibers build={payout} look={{ freq: 0.16, speed: 1.5, idle: 0.75, gain: 1, fog: wet ? 0.012 : 0.004 }} radial={12} />
      {wet ? (
        <>
          <Strata camY={y} gain={range(t, hit + 0.3, hit + 1.2)} />
          <MarineSnow center={[cx, y - 2, 0]} box={[22, 26, 22]} count={2200} size={0.03} gain={1.4} drift={[0.1, 0.25, 0.05]} fog={0.05} color={FIBER_WHITE} />
        </>
      ) : null}
      <Foam k={(t - hit + 0.1) / 0.42} />
    </CableStage>
  );
};
