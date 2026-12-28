import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { N8AOPass } from "n8ao";

/** Contact shading in corners and between parts, then tone mapping. */
export default function Effects() {
  const { gl, scene, camera, size, viewport } = useThree();
  const pass = useRef<{ composer: EffectComposer; ao: N8AOPass } | null>(null);
  useEffect(() => {
    const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
    const ao = new N8AOPass(scene, camera, 1, 1);
    ao.beautyRenderTarget.samples = 4;
    ao.configuration.gammaCorrection = false;
    ao.configuration.aoRadius = 0.55;
    ao.configuration.distanceFalloff = 0.9;
    ao.configuration.intensity = 2.6;
    ao.setQualityMode("Medium");
    composer.addPass(ao);
    composer.addPass(new OutputPass());
    pass.current = { composer, ao };
    return () => {
      pass.current = null;
      ao.dispose?.();
      composer.dispose();
    };
  }, [gl, scene, camera]);
  useEffect(() => {
    pass.current?.composer.setPixelRatio(viewport.dpr);
    pass.current?.composer.setSize(size.width, size.height);
  }, [size, viewport.dpr, gl, scene, camera]);
  useFrame((_, dt) => pass.current?.composer.render(dt), 1);
  return null;
}
