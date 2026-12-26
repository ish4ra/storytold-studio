import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG, BRIGHT_FRAG, DOF_FRAG, lin, QUAD_VERT } from '../cable3d/shaders';
import { once } from './geometry';
import { TUNGSTEN, VAULT_GRADE } from './materials';

const NEAR = 0.1;
const FAR = 90;
/** Everything on this layer refracts the rest of the scene, so it is drawn against a grab of it */
export const GLASS_LAYER = 3;
/** Opaque scene behind the glass; `GlassPane` reads it, the post pass fills it */
export const grab: { texture: THREE.Texture | null; size: THREE.Vector2 } = { texture: null, size: new THREE.Vector2(1, 1) };

/** Watch-photography tent: big white softboxes, narrow black flags between them, one warm kicker */
function buildStudio(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1d242b');
  const panel = (color: string, power: number, size: [number, number], pos: Vec3) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel('#ffffff', 6.5, [9, 5], [-6, 8, 6]);
  panel('#eaf3ff', 5, [2.6, 13], [10, 1, 5]);
  panel('#dfeaf6', 2.2, [14, 3], [0, 3, 12]);
  panel('#ffffff', 4, [12, 1.4], [2, 9, -5]);
  panel('#bcd3ea', 2.6, [3, 12], [-11, 0, 1]);
  panel('#ffc98a', 2.4, [9, 1.8], [3, -8, 6]);
  panel('#a9bdd1', 1.8, [16, 5], [0, -9, 2]);
  // Strip banks either side of the lens: these are the long highlights on every bolt
  panel('#ffffff', 7, [1.3, 13], [-4.6, 1, 9]);
  panel('#f2f8ff', 5, [0.7, 13], [4.2, 1, 10]);
  panel('#dbe8f5', 2.6, [13, 0.9], [0, -4.5, 9]);
  // Black flags give the bright metal its crisp edges
  panel('#05080b', 1, [1.6, 10], [6.5, 3, 7]);
  panel('#05080b', 1, [9, 1.2], [-2, 3.2, 9]);
  return scene;
}

const Rig: React.FC<{ camera: CameraState; env: number; envTurn: number }> = ({ camera: c, env, envTurn }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const rt = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const out = pmrem.fromScene(buildStudio(), 0.012);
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
    camera.layers.enable(GLASS_LAYER);
    camera.updateProjectionMatrix();
  });
  return null;
};

const Key: React.FC<{ power: number; at: Vec3; aim: Vec3; span: number }> = ({ power, at, aim, span }) => {
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight('#ffffff', 1);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0005;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 3;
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
    cam.far = 34;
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

const DOWN = [4, 8, 20];
const quadMat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

export interface Lens {
  /** Distance to the sharp plane */
  focus: number;
  /** Far blur radius in pixels at 1080 wide; 0 = everything sharp */
  aperture: number;
}
interface PostProps {
  bloom: number;
  exposure: number;
  vignette: number;
  floor: number;
  /** Crimson edge flash, 0..1 */
  flash: number;
  glass: boolean;
  lens?: Lens;
}

/**
 * Opaque grab -> HDR render with refracting glass -> depth of field -> bloom -> grade. A render-priority
 * `useFrame`, which ThreeCanvas advances exactly once per Remotion frame. Never animate in here.
 */
const Post: React.FC<PostProps> = ({ bloom, exposure, vignette, floor, flash, glass, lens }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);

  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, px.x);
    const h = Math.max(2, px.y);
    const rt = (d: number, samples = 0, depth = d === 1) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: depth, samples,
      });
    const main = rt(1, 4);
    main.texture.generateMipmaps = true;
    main.texture.minFilter = THREE.LinearMipmapLinearFilter;
    main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const behind = rt(1.35, 0, true);
    const dof = rt(2);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const);
    const texel = { value: new THREE.Vector2(1 / w, 1 / h) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const lensMat = quadMat(DOF_FRAG, {
      tMap: { value: main.texture }, tDepth: { value: main.depthTexture }, uTexel: texel, uNear: { value: NEAR }, uFar: { value: FAR },
      uFocus: { value: 1 }, uAperture: { value: 0 }, uLod: { value: 0 },
    });
    const grade = quadMat(VAULT_GRADE, {
      tMap: { value: main.texture }, tDof: { value: dof.texture },
      tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uDof: { value: 0 }, uBloom: { value: 1 }, uExposure: { value: 1 }, uVignette: { value: 0.4 }, uFloor: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    return { main, behind, dof, chain, bright, blur, lensMat, grade, texel, quad, quadScene, cam: new THREE.Camera() };
  }, [gl, width, height]);

  useEffect(
    () => () => {
      rig.main.depthTexture?.dispose();
      [rig.main, rig.behind, rig.dof, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.lensMat, rig.grade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );

  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      rig.main.setSize(px.x, px.y);
      rig.behind.setSize(Math.round(px.x / 1.35), Math.round(px.y / 1.35));
      rig.dof.setSize(Math.round(px.x / 2), Math.round(px.y / 2));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.texel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.quadScene, rig.cam);
    };
    if (glass) {
      camera.layers.disable(GLASS_LAYER);
      r.setRenderTarget(rig.behind);
      r.render(scene, camera);
      camera.layers.enable(GLASS_LAYER);
      grab.texture = rig.behind.texture;
      grab.size.copy(px);
      // Shadows were just drawn for this frame
      r.shadowMap.autoUpdate = false;
    }
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    r.shadowMap.autoUpdate = true;
    const useLens = Boolean(lens && lens.aperture > 0.5);
    if (lens && useLens) {
      rig.lensMat.uniforms.uFocus.value = lens.focus;
      const ap = (lens.aperture * Math.min(px.x, px.y)) / 1080;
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
    u.uDof.value = useLens ? 1 : 0;
    u.uBloom.value = bloom;
    u.uExposure.value = exposure;
    u.uVignette.value = vignette;
    u.uFloor.value = floor;
    u.uFlash.value = flash;
    u.uSeed.value = (frame * 7) % 101;
    pass(rig.grade, null);
  }, 1);
  return null;
};

const BACK_FRAG = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
varying vec2 vUv;
void main() {
  float d = length((vUv - vec2(0.42, 0.66)) * vec2(0.8, 1.0));
  gl_FragColor = vec4(mix(uA, uB, smoothstep(0.0, 0.85, d)), 1.0);
}`;
const Backdrop: React.FC = () => {
  const mesh = useMemo(
    () => once('backdrop', () => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat(BACK_FRAG, { uA: { value: lin('#3c4a57') }, uB: { value: lin(TUNGSTEN) } }));
      m.frustumCulled = false;
      m.renderOrder = -100;
      return m;
    }),
    []
  );
  return <primitive object={mesh} />;
};

export interface VaultStageProps extends Partial<PostProps> {
  camera: CameraState;
  children: React.ReactNode;
  env?: number;
  /** Turns the softboxes around the set, so highlights glide over still metal */
  envTurn?: number;
  keyPower?: number;
  keyAt?: Vec3;
  /** Half width of the shadow-lit area around the camera target */
  span?: number;
}

/** Bright precision-cutaway stage. `camera.fov` is authored for 9:16; landscape keeps the same vertical framing. */
export const VaultStage: React.FC<VaultStageProps> = ({
  camera, children, env = 0.85, envTurn = 0, keyPower = 1.5, keyAt = [-5, 8, 9], span = 6,
  bloom = 0.13, exposure = 1, vignette = 0.32, floor = 0.74, flash = 0, glass = true, lens,
}) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: TUNGSTEN }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        shadows={{ type: THREE.PCFSoftShadowMap }}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} env={env} envTurn={envTurn} />
        <Key power={keyPower} at={keyAt} aim={camera.target} span={span} />
        <directionalLight color="#cfe4ff" intensity={0.8} position={[9, 3, 3]} />
        <directionalLight color="#ffffff" intensity={0.6} position={[-3, 6, -6]} />
        <Backdrop />
        {children}
        <Post bloom={bloom} exposure={exposure} vignette={vignette} floor={floor} flash={flash} glass={glass} lens={lens} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
