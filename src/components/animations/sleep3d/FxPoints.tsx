import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useStage, Vec3 } from '../brain3d/Brain3DStage';
import { hexToVec3 } from '../brain3d/shaders';

export type FxUniformValue = number | string | Vec3;

/**
 * Generic deterministic shader-driven point cloud.
 * - `attributes`: named per-point attributes (itemSize inferred from length / count)
 * - `uniforms`: numbers => float, '#RRGGBB' => vec3 colour, [x,y,z] => vec3
 * - uTime and uScale (perspective px scale) are supplied automatically from the stage.
 */
export const FxPoints: React.FC<{
  positions: Float32Array;
  attributes: Record<string, Float32Array>;
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, FxUniformValue>;
  /** 'additive' (light) or 'normal' (dark occluders) */
  blend?: 'additive' | 'normal';
  renderOrder?: number;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number;
  visible?: boolean;
}> = ({
  positions,
  attributes,
  vertexShader,
  fragmentShader,
  uniforms,
  blend = 'additive',
  renderOrder = 0,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  visible = true,
}) => {
  const { pxScale, time } = useStage();
  const uniformKeys = Object.keys(uniforms).sort().join(',');

  const obj = useMemo(() => {
    const count = positions.length / 3;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    Object.entries(attributes).forEach(([name, arr]) => {
      geo.setAttribute(name, new THREE.BufferAttribute(arr, Math.max(1, Math.round(arr.length / count))));
    });
    const u: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uScale: { value: 1000 },
    };
    uniformKeys.split(',').forEach((k) => {
      if (k) u[k] = { value: 0 };
    });
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: blend === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: u,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
    // attributes object identity is stable per cached cloud
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, vertexShader, fragmentShader, blend, uniformKeys]);

  useEffect(
    () => () => {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    },
    [obj]
  );

  const un = (obj.material as THREE.ShaderMaterial).uniforms;
  un.uTime.value = time;
  un.uScale.value = pxScale;
  Object.entries(uniforms).forEach(([k, v]) => {
    if (typeof v === 'number') {
      un[k].value = v;
    } else if (typeof v === 'string') {
      const rgb = hexToVec3(v);
      if (!(un[k].value instanceof THREE.Vector3)) un[k].value = new THREE.Vector3();
      (un[k].value as THREE.Vector3).set(rgb[0], rgb[1], rgb[2]);
    } else {
      if (!(un[k].value instanceof THREE.Vector3)) un[k].value = new THREE.Vector3();
      (un[k].value as THREE.Vector3).set(v[0], v[1], v[2]);
    }
  });
  obj.renderOrder = renderOrder;
  obj.visible = visible;
  obj.position.set(...position);
  obj.rotation.set(...rotation);
  obj.scale.setScalar(scale);

  return <primitive object={obj} />;
};
