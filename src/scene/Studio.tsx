import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Backdrop } from "./types";

export const backdrops: Record<
  Backdrop,
  { sky: string; horizon: string; pool: string; grid: string; shadow: number; env: number; key: number }
> = {
  Graphite: { sky: "#1c1d1e", horizon: "#383a3b", pool: "#7d8081", grid: "#a2a6a8", shadow: 0.45, env: 1, key: 2.3 },
  Daylight: { sky: "#b4b9bc", horizon: "#d6dadc", pool: "#f4f5f6", grid: "#868c90", shadow: 0.3, env: 1.15, key: 2.8 },
};

/** Photographic softboxes, rendered once into a reflection map. */
function softboxes() {
  const scene = new THREE.Scene();
  const panel = (color: string, power: number, size: [number, number], pos: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(30, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: "varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "varying float h; void main(){ vec3 c = mix(vec3(0.34,0.345,0.35), vec3(0.72,0.735,0.75), smoothstep(-0.4, 0.9, h)); gl_FragColor = vec4(c, 1.0); }",
      }),
    ),
  );
  panel("#ffffff", 7, [9, 9], [2, 15, 3]);
  panel("#fff3e2", 6, [4, 13], [14, 5, 7]);
  panel("#eaf1fa", 5, [4, 13], [-14, 5, 6]);
  panel("#ffffff", 3.2, [15, 1.6], [0, 9, 15]);
  panel("#f5f8fc", 4.5, [12, 4], [0, 8, -14]);
  return scene;
}

export function Studio({ backdrop, high, wide, shadows, grounded }: { backdrop: Backdrop; high: boolean; wide: boolean; shadows: boolean; grounded: boolean }) {
  const { gl, scene, invalidate } = useThree();
  const look = backdrops[backdrop];
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl),
      source = softboxes(),
      map = pmrem.fromScene(source, 0.025);
    scene.environment = map.texture;
    invalidate();
    source.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    pmrem.dispose();
    return () => {
      scene.environment = null;
      map.dispose();
    };
  }, [gl, scene, invalidate]);
  useEffect(() => {
    scene.environmentIntensity = look.env;
    invalidate();
  }, [scene, look, invalidate]);
  const sky = useMemo(
    () => ({
      top: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
    }),
    [],
  );
  const floor = useMemo(
    () => ({
      pool: { value: new THREE.Color() },
      contact: { value: 0 },
    }),
    [],
  );
  sky.top.value.set(look.sky);
  sky.horizon.value.set(look.horizon);
  floor.pool.value.set(look.pool);
  floor.contact.value = grounded ? 0.62 : 0;
  const extent = wide ? 13 : 5.2;
  return (
    <>
      <mesh renderOrder={-10} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[70, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          toneMapped={false}
          uniforms={sky}
          vertexShader="varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
          fragmentShader={`varying float h; uniform vec3 top; uniform vec3 horizon;
            void main(){ gl_FragColor = vec4(mix(horizon, top, smoothstep(0.0, 0.55, abs(h))), 1.0);
            #include <colorspace_fragment>
            }`}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.112, 0]} renderOrder={-9} raycast={() => null}>
        <circleGeometry args={[24, 64]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          toneMapped={false}
          uniforms={floor}
          vertexShader="varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
          fragmentShader={`varying vec2 p; uniform vec3 pool; uniform float contact;
            void main(){
              float r = length(p);
              float glow = exp(-r * r / 70.0) * 0.62;
              // Soft occlusion where the printer stands on the floor.
              vec2 d = max(abs(p) - vec2(2.25, 2.35), 0.0);
              float under = contact * exp(-length(d) * 2.6);
              gl_FragColor = vec4(pool * (1.0 - under), max(glow, under));
              #include <colorspace_fragment>
            }`}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.105, 0]} receiveShadow renderOrder={-8} raycast={() => null}>
        <planeGeometry args={[80, 80]} />
        <shadowMaterial transparent opacity={look.shadow} depthWrite={false} />
      </mesh>
      <directionalLight
        key={`${high}-${wide}-${shadows}`}
        position={[7, 15, 9]}
        intensity={look.key}
        color="#fff8ee"
        castShadow={shadows}
        shadow-mapSize={high ? [2048, 2048] : [1024, 1024]}
        shadow-radius={high ? 5 : 2.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent * 1.1}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={42}
      />
      <directionalLight position={[-9, 6, 5]} intensity={0.7} color="#e6eefa" />
      <directionalLight position={[-3, 8, -10]} intensity={1.1} color="#f6f8fb" />
    </>
  );
}
