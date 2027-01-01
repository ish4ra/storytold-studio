import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG, BRIGHT_FRAG, DOF_FRAG, lin, QUAD_VERT } from '../cable3d/shaders';
import { once } from '../vault3d/geometry';
import { DEMON_GRADE, ION, SLATE, TUNGSTEN } from './materials';

const NEAR = 0.1;
const FAR = 90;
const DOWN = [4, 8, 20];

/** What the polished metal reflects: a ceiling of white lab floodlights, dark slate walls and one warm tungsten strip */
function buildLab(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#3d4651');
  const panel = (color: string, power: number, size: [number, number], pos: Vec3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel('#ffffff', 8, [7, 4], [-3.5, 9, 3]);
  panel('#f3f8ff', 6, [5, 3], [5, 9, -1]);
  panel('#ffffff', 5, [1.3, 9], [-9, 3, 4]);
  panel('#eaf3ff', 4.4, [1.8, 10], [9, 2, 5]);
  panel(TUNGSTEN, 0.8, [1.1, 9], [7, 2, -7]);
  panel(TUNGSTEN, 1.4, [8, 0.8], [-4, 1.4, -9]);
  panel('#a7b2bf', 0.95, [20, 10], [0, -9, 0]);
  // Black flags give the mirror finish its crisp edges
  panel('#04070b', 1, [2.2, 8], [4.4, 1.5, 8.6]);
  panel('#04070b', 1, [12, 1.3], [0, 4.4, 8.6]);
  panel('#04070b', 1, [1.8, 9], [-6.4, 1, 7]);
  return scene;
}

const Rig: React.FC<{ camera: CameraState; env: number; envTurn: number }> = ({ camera: c, env, envTurn }) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const rt = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl), out = pmrem.fromScene(buildLab(), 0.008);
    pmrem.dispose();
    return out;
  }, [gl]);
  useEffect(() => () => rt.dispose(), [rt]);
  scene.environment = rt.texture;
  scene.environmentIntensity = env;
  scene.environmentRotation.set(0, envTurn, 0);
  useLayoutEffect(() => {
    const roll = c.roll ?? 0;
    camera.position.set(...c.position);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(...c.target);
    camera.fov = c.fov;
    camera.near = NEAR;
    camera.far = FAR;
    camera.updateProjectionMatrix();
  });
  return null;
};

const Key: React.FC<{ power: number; at: Vec3; aim: Vec3; span: number }> = ({ power, at, aim, span }) => {
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight('#ffffff', 1);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 4;
    return l;
  }, []);
  light.intensity = power;
  light.position.set(aim[0] + at[0], aim[1] + at[1], aim[2] + at[2]);
  light.target.position.set(...aim);
  const cam = light.shadow.camera;
  if (cam.right !== span) {
    cam.left = cam.bottom = -span;
    cam.right = cam.top = span;
    cam.near = 1;
    cam.far = 40;
    cam.updateProjectionMatrix();
  }
  useEffect(() => () => light.dispose(), [light]);
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  );
};

const quadMat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

interface PostProps {
  bloom: number;
  exposure: number;
  /** Darkens the strip under the captions */
  floor: number;
  /** Ionization flash over the lens, and where it starts on screen */
  flash: number;
  flashAt: [number, number];
  lens?: { focus: number; aperture: number };
}

/** HDR render -> depth of field -> bloom -> grade. A render-priority `useFrame`, advanced once per Remotion frame. Never animate in here. */
const Post: React.FC<PostProps> = ({ bloom, exposure, floor, flash, flashAt, lens }) => {
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);
  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, px.x), h = Math.max(2, px.y);
    const rt = (d: number, samples = 0) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: d === 1, samples,
      });
    const main = rt(1, 4), dof = rt(2);
    main.texture.generateMipmaps = true;
    main.texture.minFilter = THREE.LinearMipmapLinearFilter;
    main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const), texel = { value: new THREE.Vector2(1 / w, 1 / h) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const lensMat = quadMat(DOF_FRAG, {
      tMap: { value: main.texture }, tDepth: { value: main.depthTexture }, uTexel: texel, uNear: { value: NEAR }, uFar: { value: FAR },
      uFocus: { value: 1 }, uAperture: { value: 0 }, uLod: { value: 0 },
    });
    const grade = quadMat(DEMON_GRADE, {
      tMap: { value: main.texture }, tDof: { value: dof.texture }, tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uDof: { value: 0 }, uBloom: { value: 1 }, uExposure: { value: 1 }, uFloor: { value: 0 }, uFlash: { value: 0 }, uFlashAt: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: w / h },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade), scene = new THREE.Scene();
    quad.frustumCulled = false;
    scene.add(quad);
    return { main, dof, chain, bright, blur, lensMat, grade, texel, quad, scene, cam: new THREE.Camera() };
  }, [gl, width, height]);
  useEffect(
    () => () => {
      rig.main.depthTexture?.dispose();
      [rig.main, rig.dof, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.lensMat, rig.grade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );
  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      rig.main.setSize(px.x, px.y);
      rig.dof.setSize(Math.round(px.x / 2), Math.round(px.y / 2));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.texel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.scene, rig.cam);
    };
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    const on = Boolean(lens && lens.aperture > 0.5);
    if (lens && on) {
      const ap = (lens.aperture * Math.min(px.x, px.y)) / 1080;
      rig.lensMat.uniforms.uFocus.value = lens.focus;
      rig.lensMat.uniforms.uAperture.value = ap;
      rig.lensMat.uniforms.uLod.value = Math.max(0, Math.log2((ap * 1.5 * 1.8) / Math.sqrt(28)));
      pass(rig.lensMat, rig.dof);
    }
    let src: THREE.WebGLRenderTarget | null = null;
    rig.chain.forEach(([a, b]) => {
      if (!src) pass(rig.bright, a);
      else {
        rig.blur.uniforms.tMap.value = src.texture;
        rig.blur.uniforms.uDir.value.set(0, 0);
        pass(rig.blur, a);
      }
      for (let i = 0; i < 2; i++) {
        rig.blur.uniforms.tMap.value = a.texture;
        rig.blur.uniforms.uDir.value.set((1 + i) / a.width, 0);
        pass(rig.blur, b);
        rig.blur.uniforms.tMap.value = b.texture;
        rig.blur.uniforms.uDir.value.set(0, (1 + i) / a.height);
        pass(rig.blur, a);
      }
      src = a;
    });
    const u = rig.grade.uniforms;
    u.uDof.value = on ? 1 : 0;
    u.uBloom.value = bloom;
    u.uExposure.value = exposure;
    u.uFloor.value = floor;
    u.uFlash.value = flash;
    u.uFlashAt.value.set(...flashAt);
    u.uAspect.value = px.x / px.y;
    pass(rig.grade, null);
  }, 1);
  return null;
};

const BACK_FRAG = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uIon;
uniform float uGlow;
uniform float uDay;
varying vec2 vUv;
void main() {
  // Floodlit slate wall: brightest behind the work, falling off to #18202C
  float d = length((vUv - vec2(0.5, 0.66)) * vec2(0.75, 1.0));
  vec3 c = mix(uA, uB, smoothstep(0.0, 0.75, d)) * uDay;
  c += uIon * uGlow * exp(-d * 2.4);
  gl_FragColor = vec4(c, 1.0);
}`;
const Backdrop: React.FC<{ glow: number; day: number }> = ({ glow, day }) => {
  const mesh = useMemo(
    () => once('demon-backdrop', () => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat(BACK_FRAG, { uA: { value: lin('#7688a0') }, uB: { value: lin('#1d2633') }, uIon: { value: lin(ION) }, uGlow: { value: 0 }, uDay: { value: 1 } }));
      m.frustumCulled = false;
      m.renderOrder = -100;
      return m;
    }),
    []
  );
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uGlow.value = glow;
  u.uDay.value = day;
  return <primitive object={mesh} />;
};

export interface DemonStageProps extends Partial<PostProps> {
  camera: CameraState;
  children: React.ReactNode;
  /** 1 = floodlights on */
  day?: number;
  envTurn?: number;
  /** Blue light in the room: on the wall, and as a point light at the core */
  ion?: number;
  ionAt?: Vec3;
  keyAt?: Vec3;
  span?: number;
}

/** Floodlit 1946 metal lab. `camera.fov` is authored for 9:16; landscape keeps the same vertical framing. */
export const DemonStage: React.FC<DemonStageProps> = ({
  camera, children, day = 1, envTurn = 0, ion = 0, ionAt = [0, 0.1, 0], keyAt = [-4.5, 10, 5.5], span = 6.5,
  bloom = 0.16, exposure = 1, floor = 0.25, flash = 0, flashAt = [0.5, 0.55], lens,
}) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: SLATE }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        shadows={{ type: THREE.PCFSoftShadowMap }}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} env={0.95 * day} envTurn={envTurn} />
        <Key power={2.4 * day} at={keyAt} aim={camera.target} span={span} />
        <directionalLight color={TUNGSTEN} intensity={0.3 * day} position={[7, 3.5, -7]} />
        <directionalLight color="#cfe4ff" intensity={0.7 * day} position={[7, 4, 7]} />
        <pointLight color={ION} intensity={45 * ion} distance={40} decay={1.7} position={ionAt} />
        <Backdrop glow={0.55 * ion} day={day} />
        {children}
        <Post bloom={bloom} exposure={exposure} floor={floor} flash={flash} flashAt={flashAt} lens={lens} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
