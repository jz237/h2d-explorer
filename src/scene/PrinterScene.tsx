import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import { parts, type Part } from "../data/components";
import { buildPart } from "./models";
import { explodedPosition, explodedSwing, toolIds } from "./explosionTransforms";
import { chamber } from "./materials";
import { CameraRig } from "./CameraRig";
import { acceleratedRaycast, MeshBVH } from "three-mesh-bvh";
import { Studio } from "./Studio";
import { Guides } from "./Guides";
import { LabelLayout } from "./LabelLayout";
import type { ViewerState } from "./types";
import { PrintDemo } from "./PrintDemo";
import { samplePattern } from "./printPatterns";
import { getPrintInfo, type PrintModel } from "../data/printGallery";

// Only High quality pays for the ambient-occlusion code.
const Effects = lazy(() => import("./Effects"));
/** Without a GPU the full pipeline is unusable, so start on Balanced. */
function softwareRenderer() {
  const gl = document.createElement("canvas").getContext("webgl2");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return /swiftshader|llvmpipe|software/i.test(name);
}
export function highlighted(p: Part, s: ViewerState) {
  if (s.tourFocus.length) return s.tourFocus.includes(p.id);
  switch (s.mode) {
    case "Motion":
      return ["Motion system", "Build platform"].includes(p.category);
    case "Filament":
      return ["Filament system", "Dual toolhead"].includes(p.category);
    case "Heat map":
      return ["hotend-left", "hotend-right", "bed", "chamber-heater"].includes(
        p.id,
      );
    case "Airflow":
      return (
        p.category === "Climate & air" || ["tool-fans", "ducts"].includes(p.id)
      );
    case "Electronics":
      return (
        p.category === "Electronics" ||
        p.category === "Sensors" ||
        p.id === "motors" ||
        p.id === "filament-sensor"
      );
    case "Maintenance":
      return Boolean(p.maintenance);
    case "Print demo":
      return ["Build platform", "Dual toolhead", "Motion system"].includes(
        p.category,
      );
    case "Dual nozzle":
      return !["Enclosure"].includes(p.category) || p.id === "frame";
    default:
      return true;
  }
}
function motion(
  t: number,
  mode?: string,
  nozzle = "Left",
  model: PrintModel = "lantern",
) {
  if (mode === "Print demo") {
    const frame = samplePattern(t, model);
    return {
      x: frame.x + (nozzle === "Left" ? 0.24 : -0.24),
      z: frame.z - 0.65,
    };
  }
  return { x: Math.sin(t * 0.53) * 1.15, z: Math.cos(t * 0.37) * 1.1 };
}
function Flow({
  state,
  time,
}: {
  state: ViewerState;
  time: React.RefObject<number>;
}) {
  const particles = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const paths = useMemo(
    () =>
      (state.mode === "Airflow"
        ? [
            [
              [-1.9, 2.9, 0.2],
              [-0.8, 2.9, 0.2],
              [0.4, 2.7, 0.2],
              [1.15, 3.0, -1.6],
              [1.1, 3.05, -3.1],
            ],
            [
              [-1.9, 2.7, -1.5],
              [-1.2, 3.6, -1],
              [0, 4.4, 0],
              [0.1, 3.85, 1.1],
              [0.6, 2.4, 0.4],
            ],
          ]
        : [
            [
              [state.nozzle === "Left" ? -1.5 : 1.5, 7.5, -0.1],
              [-1.6, 6.5, -2.85],
              [-1.5, state.nozzle === "Left" ? 5.89 : 5.55, -2.45],
              [-0.4, state.nozzle === "Left" ? 5.89 : 5.55, -2.15],
              [0.95, 5.75, -1.35],
              [0.98, 5.78, -0.3],
              [state.nozzle === "Left" ? -0.29 : 0.29, 5.5, 0.52],
              [state.nozzle === "Left" ? -0.24 : 0.24, 4.6, 0.6],
              [state.nozzle === "Left" ? -0.24 : 0.24, 3.7, 0.65],
            ],
          ]
      ).map(
        (ps) =>
          new THREE.CatmullRomCurve3(ps.map((p) => new THREE.Vector3(...p))),
      ),
    [state.mode, state.nozzle],
  );
  useFrame(() => {
    if (!particles.current) return;
    for (let i = 0; i < 40; i++) {
      const curve = paths[i % paths.length];
      const t = (i / 40 + time.current * 0.14) % 1;
      dummy.position.copy(curve.getPoint(t));
      dummy.scale.setScalar(state.mode === "Airflow" ? 0.055 : 0.035);
      dummy.updateMatrix();
      particles.current.setMatrixAt(i, dummy.matrix);
    }
    particles.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      {paths.map((p, i) => (
        <Line
          key={i}
          points={p.getPoints(50)}
          color={
            state.mode === "Airflow"
              ? "#73bddd"
              : state.nozzle === "Left"
                ? "#b5ed87"
                : "#acbff0"
          }
          lineWidth={1}
          transparent
          opacity={0.24}
        />
      ))}
      <instancedMesh
        ref={particles}
        args={[undefined, undefined, 40]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial
          color={
            state.mode === "Airflow"
              ? "#8ce1fa"
              : state.nozzle === "Left"
                ? "#b5ed87"
                : "#acbff0"
          }
        />
      </instancedMesh>
    </group>
  );
}
function AssemblyPart({
  part,
  state,
  onSelect,
  time,
  clipping,
  showLabel,
  blocking,
}: {
  part: Part;
  blocking: boolean;
  state: ViewerState;
  onSelect: (id: string) => void;
  time: React.RefObject<number>;
  clipping: THREE.Plane[];
  showLabel: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const model = useMemo(() => buildPart(part.id), [part.id]);
  const tubeTravel = useRef(new THREE.Vector2());
  const [hovered, setHovered] = useState(false);
  const { invalidate } = useThree();
  const hidden =
    (state.mode === "Toolhead" && !toolIds.has(part.id)) ||
    (state.mode === "Print demo" && state.printCamera === "Inspect") ||
    state.hidden.includes(part.id) ||
    (!state.showAMS && part.id === "ams") ||
    (state.isolate.length > 0 && !state.isolate.includes(part.id));
  useEffect(() => {
    setHovered(false);
    document.body.style.cursor = "auto";
  }, [state.cameraKey]);
  const emphasis = highlighted(part, state);
  const isSelected = state.selected === part.id;
  const active = !["Standard", "Exploded", "Toolhead"].includes(state.mode);
  useEffect(() => {
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mat = o.material as
        THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      mat.clippingPlanes = clipping;
      // A cutaway should reveal the inside faces of shells, not empty space.
      mat.side = clipping.length ? THREE.DoubleSide : THREE.FrontSide;
      const ghost =
        state.ghost.includes(part.id) ||
        (blocking && !isSelected) ||
        // The front corner screw stands right in the print close-ups.
        (part.id === "z-rods" &&
          state.mode === "Print demo" &&
          state.printCamera !== "Overview") ||
        (!emphasis && active) ||
        (part.id === "tool-cover" &&
          (active ||
            Boolean(state.selected && state.selected !== "tool-cover")));
      const clear = o.userData.baseTransparent as boolean;
      mat.opacity = ghost ? (clear ? 0.03 : 0.055) : o.userData.baseOpacity;
      mat.transparent = ghost || clear;
      mat.depthWrite = !ghost && !clear;
      // Ghosted parts neither cast shadows nor block picking what they cover.
      o.castShadow = !ghost && !clear;
      o.raycast = ghost ? () => {} : acceleratedRaycast;
      mat.needsUpdate = true;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      mat.color.copy(o.userData.baseColor);
      const lit = o.userData.baseEmissiveIntensity > 0 &&
        (o.userData.baseEmissive as THREE.Color).getHex() !== 0;
      mat.emissive.copy(o.userData.baseEmissive);
      mat.emissiveIntensity = ghost && lit ? 0.1 : o.userData.baseEmissiveIntensity;
      if (lit) return;
      if (isSelected || hovered) {
        // Scaled by the finish so black plastic does not turn green.
        const { r, g, b } = o.userData.baseColor as THREE.Color;
        mat.emissive.set("#a6e07c");
        mat.emissiveIntensity =
          (isSelected ? 0.03 : 0.035) * Math.min(1, 0.2 + (r + g + b) * 2);
      } else if (state.selected && !ghost) mat.color.multiplyScalar(0.62);
      if (state.mode === "Heat map" && emphasis) {
        const c = part.id.includes("hotend")
          ? "#ff7448"
          : part.id === "bed"
            ? "#e9a446"
            : "#d2c873";
        mat.color.set(c);
        mat.emissive.set(c);
        mat.emissiveIntensity = 0.2;
      } else if (state.mode === "Electronics" && emphasis && !isSelected) {
        mat.emissive.set("#73b8bd");
        mat.emissiveIntensity = 0.02;
      }
      mat.needsUpdate = true;
    });
    invalidate();
  }, [
    model,
    clipping,
    state.mode,
    state.printCamera,
    state.ghost,
    state.selected,
    blocking,
    emphasis,
    active,
    hovered,
    isSelected,
    part.id,
    invalidate,
  ]);
  useEffect(
    () => () => {
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          // Textures are shared between parts, so only the material goes.
          (o.material as THREE.Material).dispose();
        }
      });
    },
    [model],
  );
  useEffect(() => {
    // Pointer picking walks a tree instead of every triangle. Built after the
    // first frames so it never delays the model appearing.
    const timer = setTimeout(
      () =>
        model.traverse((o) => {
          if (
            o instanceof THREE.Mesh &&
            o.name !== "flexible-feed-tube" &&
            o.geometry.attributes.position.count > 600
          )
            o.geometry.boundsTree = new MeshBVH(o.geometry);
        }),
      400 + parts.indexOf(part) * 25,
    );
    return () => clearTimeout(timer);
  }, [model, part]);
  useFrame((_, dt) => {
    if (!group.current || hidden) return;
    const pos = explodedPosition(part, state);
    const demo = ["Motion", "Print demo", "Dual nozzle"].includes(state.mode);
    const m = motion(time.current, state.mode, state.nozzle, state.printModel);
    if (demo && state.explosion < 0.02) {
      if (toolIds.has(part.id)) {
        pos[0] += m.x;
        pos[2] += m.z;
      }
      if (part.id === "x-rail") pos[2] += m.z;
      if (["bed", "plate", "bed-frame", "bed-sensors"].includes(part.id))
        pos[1] +=
          state.mode === "Print demo"
            ? samplePattern(time.current, state.printModel).bedOffset
            : state.mode === "Motion"
              ? -(1 + Math.sin(time.current * 0.2)) * 0.45
              : 0;
      if (
        state.mode === "Dual nozzle" &&
        ["hotend-left", "lift"].includes(part.id)
      )
        pos[1] += state.nozzle === "Right" ? 0.16 : 0;
    }
    const dest = new THREE.Vector3(...pos);
    group.current.position.lerp(
      dest,
      state.reducedMotion || state.mode === "Print demo"
        ? 1
        : 1 - Math.exp(-dt * 9),
    );
    if (part.hinge) {
      const swing = explodedSwing(part, state),
        turn = swing - group.current.rotation.y;
      group.current.rotation.y +=
        turn * (state.reducedMotion ? 1 : 1 - Math.exp(-dt * 9));
      if (Math.abs(turn) > 0.001) invalidate();
    }
    if (group.current.position.distanceTo(dest) > 0.001) invalidate();
    if (part.id === "ptfe" || part.id === "harness") {
      const following = demo && state.explosion < 0.02;
      const x = following ? m.x : 0,
        z = following ? m.z : 0;
      const travel = tubeTravel.current;
      const alpha =
        state.reducedMotion || state.mode === "Print demo"
          ? 1
          : 1 - Math.exp(-dt * 9);
      travel.x += (x - travel.x) * alpha;
      travel.y += (z - travel.y) * alpha;
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || o.name !== "flexible-feed-tube")
          return;
        const rest = o.userData.restPositions as Float32Array;
        const attribute = o.geometry.attributes
          .position as THREE.BufferAttribute;
        const { ring, rings } = o.userData as { ring: number; rings: number };
        // Vertices run ring by ring along the tube. Keep the rear end fixed;
        // smoothly distribute the carriage displacement toward the free end.
        for (let i = 0; i < attribute.count; i++) {
          const t = Math.floor(i / ring) / rings;
          const w = t * t * (3 - 2 * t);
          attribute.setXYZ(
            i,
            rest[i * 3] + travel.x * w,
            rest[i * 3 + 1],
            rest[i * 3 + 2] + travel.y * w,
          );
        }
        attribute.needsUpdate = true;
        o.geometry.computeVertexNormals();
      });
      if (Math.abs(x - travel.x) + Math.abs(z - travel.y) > 0.001) invalidate();
    }
    if (state.running && !state.reducedMotion)
      model.traverse((o) => {
        if (o.name === "fan-rotor") o.rotation.z += dt * 5 * state.speed;
      });
  });
  const select = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(part.id);
  };
  return (
    <group
      ref={group}
      position={part.position}
      visible={!hidden}
      onClick={select}
      onDoubleClick={select}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      <primitive object={model} />
      {(showLabel || hovered) && !hidden && (
        <Html
          position={[0.3, 0.3, 0.1]}
          center
          zIndexRange={[10, 0]}
          style={{ pointerEvents: "none" }}
        >
          <span className={"part-label " + (isSelected ? "chosen" : "")}>
            <i />
            {part.name}
          </span>
        </Html>
      )}
    </group>
  );
}
function World({
  state,
  onSelect,
  onReady,
  balanced,
  lite,
  onPrintProgress,
  onSlow,
}: {
  state: ViewerState;
  onSelect: (id: string) => void;
  onReady: () => void;
  balanced: boolean;
  lite: boolean;
  onPrintProgress: (progress: number) => void;
  onSlow: () => void;
}) {
  const [blockers, setBlockers] = useState<string[]>([]);
  const pace = useRef({ frames: 0, total: 0 });
  const time = useRef(0);
  const printDuration = getPrintInfo(state.printModel).duration;
  const lastPrintProgress = useRef(-1);
  const { invalidate, gl } = useThree();
  const clipping = useMemo(() => {
    if (state.section === "Off") return [];
    const n =
      state.section === "X"
        ? new THREE.Vector3(-1, 0, 0)
        : state.section === "Y"
          ? new THREE.Vector3(0, -1, 0)
          : new THREE.Vector3(0, 0, -1);
    return [
      new THREE.Plane(
        n,
        state.section === "Y"
          ? 3.13 + state.sectionPosition * 3.2
          : state.sectionPosition * 2.6,
      ),
    ];
  }, [state.section, state.sectionPosition]);
  useEffect(() => {
    gl.localClippingEnabled = true;
    onReady();
  }, [gl, onReady]);
  useFrame((_, dt) => {
    // Sustained slow frames during playback: Auto quality steps down.
    if (state.running && !balanced && dt < 0.5) {
      pace.current.total += dt;
      if (++pace.current.frames === 60) {
        if (pace.current.total / 60 > 0.034) onSlow();
        pace.current = { frames: 0, total: 0 };
      }
    }
    if (state.running && !state.reducedMotion) {
      time.current += Math.min(dt, 0.05) * state.speed;
      if (state.mode === "Print demo")
        time.current = Math.min(time.current, printDuration);
      invalidate();
    }
    if (state.mode === "Print demo") {
      const progress = Math.floor((time.current / printDuration) * 100 + 1e-7);
      if (progress !== lastPrintProgress.current) {
        lastPrintProgress.current = progress;
        onPrintProgress(progress);
      }
    }
  });
  useEffect(() => {
    // Walls keep studio light out of the chamber only while they are there.
    chamber.value =
      state.mode === "Toolhead" || state.isolate.length
        ? 0
        : state.selected || !["Standard", "Exploded"].includes(state.mode)
          ? 0.35
          : Math.max(0, 1 - state.explosion * 3);
    invalidate();
  }, [state, invalidate]);
  useEffect(() => {
    time.current = 0;
    lastPrintProgress.current = -1;
    invalidate();
  }, [state.mode, state.printModel, invalidate]);
  useEffect(() => {
    if (state.mode === "Print demo") {
      time.current = (state.printSeek * printDuration) / 100;
      lastPrintProgress.current = -1;
      invalidate();
    }
  }, [
    state.printSeek,
    state.printKey,
    state.mode,
    state.printModel,
    printDuration,
    invalidate,
  ]);
  const modeLabels: Partial<Record<ViewerState["mode"], string[]>> = {
    Standard:
      state.view === "Rear"
        ? ["rear-panel", "exhaust"]
        : ["display", "door", "plate"],
    "Dual nozzle": ["extruders", "hotend-left", "hotend-right", "lift"],
    "Print demo": ["carriage", "plate"],
    Toolhead: ["tool-cover", "ducts", "cutter", "hotend-right", "extruders", "heater", "carriage", "tool-pcb", "tool-fans"],
    Filament: ["ams", "ptfe", "extruders", "hotend-left"],
    Airflow: ["aux-fan", "ducts", "filter", "exhaust"],
  };
  const labels = state.selected
    ? [state.selected]
    : state.labelCategory !== "All"
      ? parts
          .filter((p) => p.category === state.labelCategory)
          .slice(0, 4)
          .map((p) => p.id)
      : (modeLabels[state.mode] ??
        parts
          .filter((p) => highlighted(p, state))
          .filter((p) => p.id !== "frame")
          .slice(0, 4)
          .map((p) => p.id));
  return (
    <>
      <Studio
        backdrop={state.backdrop}
        high={!balanced}
        shadows={!lite}
        grounded={state.mode !== "Toolhead" && !state.isolate.length && !(state.mode === "Print demo" && state.printCamera === "Inspect")}
        wide={state.explosion > 0.02}
      />
      {/* Chamber lighting strip */}
      <pointLight
        position={[0, 5.45, 1.7]}
        intensity={7}
        distance={7}
        decay={1.6}
        color="#f3f7ff"
      />
      {state.guides && state.explosion > 0.02 && <Guides state={state} />}
      {!balanced && (
        <Suspense fallback={null}>
          <Effects />
        </Suspense>
      )}
      <group>
        {parts.map((part) => (
          <AssemblyPart
            key={part.id}
            part={part}
            state={state}
            onSelect={onSelect}
            time={time}
            clipping={clipping}
            blocking={blockers.includes(part.id)}
            showLabel={state.labels && labels.includes(part.id)}
          />
        ))}
      </group>
      {(state.mode === "Filament" || state.mode === "Airflow") && (
        <Flow state={state} time={time} />
      )}
      {state.mode === "Print demo" && state.explosion < 0.02 && (
        <PrintDemo time={time} state={state} clipping={clipping} />
      )}
      {state.mode === "Dual nozzle" && (
        <group position={[0, 1.99, 0]}>
          <mesh position={[0, 0.68, 0]}>
            <boxGeometry args={[1.75, 0.16, 0.7]} />
            <meshStandardMaterial color="#7fc25c" roughness={0.42} />
          </mesh>
          {[-0.7, 0.7].map((x) => (
            <mesh key={x} position={[x, 0.28, 0]}>
              <boxGeometry args={[0.22, 0.7, 0.7]} />
              <meshStandardMaterial color="#7fc25c" roughness={0.42} />
            </mesh>
          ))}
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} position={[-0.49 + i * 0.163, 0.28, 0]}>
              <boxGeometry args={[0.06, 0.61, 0.56]} />
              <meshStandardMaterial
                color="#86b9dc"
                transparent
                opacity={0.75}
              />
            </mesh>
          ))}
        </group>
      )}
      <CameraRig state={state} time={time} onBlockers={setBlockers} />
      <LabelLayout />
    </>
  );
}
export default function PrinterScene({
  state,
  onSelect,
  onReady,
  onPrintProgress,
}: {
  state: ViewerState;
  onSelect: (id: string) => void;
  onReady: () => void;
  onPrintProgress: (progress: number) => void;
}) {
  // R3F also dispatches clicks after an orbit drag ends over a mesh. Track the
  // entire gesture (including out-and-back drags and pinch zoom), not just the
  // distance between pointerdown and click. Keep suppression until a new press.
  const gesture = useRef({
    pointers: new Map<number, { x: number; y: number }>(),
    moved: false,
  });
  const [narrow, setNarrow] = useState(
    () => window.matchMedia("(max-width: 1000px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1000px)");
    const change = () => setNarrow(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const [software] = useState(softwareRenderer);
  const [slow, setSlow] = useState(software);
  const balanced =
    state.quality === "Balanced" ||
    (state.quality === "Auto" && (narrow || slow));
  // With no GPU at all, a steady picture matters more than shadows.
  const lite = software && state.quality === "Auto";
  return (
    <Canvas
      onPointerDownCapture={(event) => {
        const current = gesture.current;
        if (current.pointers.size === 0) current.moved = false;
        current.pointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        });
        if (current.pointers.size > 1) current.moved = true;
      }}
      onPointerMoveCapture={(event) => {
        const current = gesture.current;
        const start = current.pointers.get(event.pointerId);
        if (
          start &&
          Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4
        )
          current.moved = true;
      }}
      onPointerUpCapture={(event) => {
        gesture.current.pointers.delete(event.pointerId);
      }}
      onPointerCancelCapture={(event) => {
        gesture.current.pointers.delete(event.pointerId);
        gesture.current.moved = true;
      }}
      onLostPointerCapture={(event) => {
        gesture.current.pointers.delete(event.pointerId);
      }}
      onWheelCapture={() => {
        gesture.current.moved = true;
      }}
      shadows={{ type: THREE.PCFShadowMap }}
      frameloop="demand"
      dpr={lite ? 0.8 : balanced ? 1 : Math.min(window.devicePixelRatio, 2)}
      onCreated={({ gl }) => {
        // Reading shader logs back stalls the first frame while drivers link.
        gl.debug.checkShaderErrors = import.meta.env.DEV;
      }}
      camera={{ position: [8, 7.2, 14.6], fov: 38, near: 0.05, far: 100 }}
      gl={{
        antialias: !lite,
        alpha: false,
        toneMapping: THREE.NeutralToneMapping,
        toneMappingExposure: 1.05,
        powerPreference: "high-performance",
      }}
      fallback={
        <div className="webgl-fallback">
          <h2>3D needs WebGL</h2>
          <p>
            Enable hardware acceleration or try another browser. Specifications
            and documentation remain available above.
          </p>
        </div>
      }
    >
      <World
        state={state}
        onSelect={(id) => {
          if (!gesture.current.moved) onSelect(id);
        }}
        onReady={onReady}
        balanced={balanced}
        lite={lite}
        onSlow={() => setSlow(true)}
        onPrintProgress={onPrintProgress}
      />
    </Canvas>
  );
}
