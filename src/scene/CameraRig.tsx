import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Box3, Mesh, Raycaster, Vector3, type Intersection, type Scene } from "three";
import { acceleratedRaycast } from "three-mesh-bvh";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { byId, parts } from "../data/components";
import { explodedPosition, explodedSwing } from "./explosionTransforms";
import type { ViewerState } from "./types";
import { samplePattern, getPrintPattern, NOZZLE_Y } from "./printPatterns";
const facing: Record<string, [number, number, number]> = {
  "rear-panel": [-0.5, 0.3, -0.9],
  buffer: [0.35, 0.5, 0.85],
  "left-panel": [-0.9, 0.3, 0.45],
  "right-panel": [0.9, 0.3, 0.45],
  exhaust: [0.35, 0.3, -0.9],
  "tool-fans": [0.4, 0.35, -0.9],
  chute: [-0.4, 0.3, -0.9],
  "aux-fan": [0.9, 0.3, 0.45],
  "chamber-heater": [0.9, 0.3, 0.45],
  filter: [-0.45, 0.35, 0.85],
  top: [0.4, 0.9, 0.7],
  bed: [0.4, 0.55, 0.8],
};
/** Measure with every part where it is heading, not where it is mid-slide. */
function settled<T>(scene: Scene, state: ViewerState, measure: () => T): T {
  const moved = parts.flatMap((part) => {
    const group = scene.getObjectByName(part.id)?.parent;
    if (!group || state.explosion === 0) return [];
    const was = { group, position: group.position.clone(), turn: group.rotation.y };
    group.position.set(...explodedPosition(part, state));
    if (part.hinge) group.rotation.y = explodedSwing(part, state);
    return [was];
  });
  scene.updateMatrixWorld(true);
  const result = measure();
  for (const { group, position, turn } of moved) {
    group.position.copy(position);
    group.rotation.y = turn;
  }
  scene.updateMatrixWorld(true);
  return result;
}
/** Parts standing between the new viewpoint and the selected assembly. */
function findBlockers(scene: Scene, eye: Vector3, box: Box3, selected: string) {
  const ray = new Raycaster(),
    center = box.getCenter(new Vector3()),
    half = box.getSize(new Vector3()).multiplyScalar(0.38),
    found = new Set<string>();
  // Hidden parts block nothing.
  const standing = parts.flatMap((part) => {
    const model = scene.getObjectByName(part.id);
    return model?.parent?.visible && part.id !== selected ? [{ id: part.id, model }] : [];
  });
  // Corners, edge middles and centre: a thin part can pass between corners.
  for (let i = 0; i < 27; i++) {
    const a = (i % 3) - 1,
      b = (Math.floor(i / 3) % 3) - 1,
      c = Math.floor(i / 9) - 1;
    const to = center.clone().add(new Vector3(a, b, c).multiply(half)),
      direction = to.sub(eye);
    ray.far = direction.length() * 0.98;
    ray.set(eye, direction.normalize());
    // Only what stands in front of the assembly, never what it contains.
    const entry = ray.ray.intersectBox(box, new Vector3());
    if (entry) ray.far = entry.distanceTo(eye) * 0.99;
    for (const { id, model } of standing) {
      if (found.has(id)) continue;
      const hits: Intersection[] = [];
      // Ghosted parts opt out of normal picking, so test the triangles directly.
      model.traverse((o) => {
        if (o instanceof Mesh && !hits.length)
          acceleratedRaycast.call(o, ray, hits);
      });
      if (hits.length) found.add(id);
    }
  }
  return [...found];
}
export function CameraRig({
  state,
  time,
  onBlockers,
}: {
  onBlockers: (ids: string[]) => void;
  state: ViewerState;
  time: React.RefObject<number>;
}) {
  const controls = useRef<OrbitImpl>(null);
  const goal = useRef<{ eye: Vector3; target: Vector3 } | null>(null);
  const { camera, scene, invalidate, size } = useThree();
  useEffect(() => {
    const zoom = state.mode === "Exploded" ? 1.56 : state.showAMS ? 1.2 : 1;
    const scale = (size.width < 650 ? 1.36 : 1) * zoom;
    let blockers: string[] = [];
    let target = new Vector3(
      0,
      state.mode === "Exploded" ? 5.2 : state.showAMS ? 4 : 3.1,
      state.mode === "Exploded" ? 0.8 : 0,
    );
    const positions = {
      // The separated parts overlap least from further round the side.
      Perspective: state.mode === "Exploded" ? [10, 8.1, 13] : [8, 7.2, 14.6],
      Front: [0, 3.3, 16],
      Rear: [0, 3.3, -16],
      Left: [-16, 3.3, 0],
      Right: [16, 3.3, 0],
      Top: [0, 19, 0.01],
      Interior: [1.5, 4.9, 8.3],
    };
    let eye = new Vector3(...positions[state.view])
      .sub(target)
      .multiplyScalar(scale)
      .add(target);
    if (state.mode === "Toolhead" && state.view === "Perspective") {
      // Three-quarter view along the line the toolhead opens on.
      target.set(0, 4.15, 0.55);
      eye = target.clone().add(
        new Vector3(8.6, 2.9, 5.2).multiplyScalar(Math.max(1, 1.45 / (size.width / size.height)) * 0.94),
      );
    }
    if (
      state.mode === "Print demo" &&
      state.view === "Perspective" &&
      !state.selected
    ) {
      target.set(0, 3.1, 0);
      eye = new Vector3(6.5, 5.8, 10)
        .sub(target)
        .multiplyScalar(scale)
        .add(target);
    }
    if (state.selected) {
      const p = byId[state.selected];
      settled(scene, state, () => {
        const model = scene.getObjectByName(p.id),
          box = model && new Box3().setFromObject(model);
        let radius = 1.4;
        target = new Vector3(...explodedPosition(p, state));
        if (box) {
          box.getCenter(target);
          radius = box.getSize(new Vector3()).length() / 2;
        }
        // Fit the assembly, and look at the side that carries its detail.
        const aspect = size.width / size.height;
        const distance =
          Math.min(17, Math.max(1.7, radius * 3.3)) * Math.max(1, 0.95 / aspect);
        eye = target
          .clone()
          .add(
            new Vector3(...(facing[p.id] ?? [0.48, 0.36, 0.86]))
              .normalize()
              .multiplyScalar(distance),
          );
        if (box) blockers = findBlockers(scene, eye, box, p.id);
      });
    }
    if (state.tourFocus.length && !state.selected) {
      const points = state.tourFocus.map(
        (id) => new Vector3(...byId[id].position),
      );
      const min = points[0].clone(),
        max = points[0].clone();
      points.forEach((p) => {
        min.min(p);
        max.max(p);
      });
      target = min.clone().add(max).multiplyScalar(0.5);
      const extent = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
      // Leave room for the physical size of each reconstructed assembly.
      const distance =
        Math.max(1, extent * 0.28 + 0.6) * (size.width < 500 ? 1.25 : 1);
      eye = target.clone().add(new Vector3(4, 2.3, 7).multiplyScalar(distance));
    }
    if (
      state.mode === "Print demo" &&
      !state.selected &&
      state.printCamera !== "Overview"
    ) {
      const frame = samplePattern(time.current, state.printModel);
      const pattern = getPrintPattern(state.printModel);
      const height = pattern.layers * pattern.layerHeight;
      const built = (frame.active.layer + 1) * pattern.layerHeight;
      target =
        state.printCamera === "Nozzle"
          ? new Vector3(frame.x, NOZZLE_Y, frame.z)
          : new Vector3(
              0,
              state.printCamera === "Inspect"
                ? height / 2
                : frame.baseY + built / 2,
              0,
            );
      const offset =
        state.printCamera === "Nozzle"
          ? new Vector3(2.4, 1.2, 3.2)
          : state.printModel === "gears"
            ? new Vector3(2.4, 3.8, 3.2)
            : new Vector3(3.3, 2.1, 4.5);
      const aspectScale = Math.max(1, 0.95 / (size.width / size.height));
      eye = target.clone().add(offset.multiplyScalar(aspectScale));
    }
    goal.current = { eye, target };
    onBlockers(blockers);
    invalidate();
    // Explosion framing is intentional only when the camera action changes, so sliders never fight user orbit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.cameraKey,
    state.selected,
    state.view,
    state.showAMS,
    state.printCamera,
    state.printModel,
    size.width,
    size.height,
  ]);
  useFrame((_, dt) => {
    if (goal.current && controls.current) {
      const alpha = state.reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
      camera.position.lerp(goal.current.eye, alpha);
      controls.current.target.lerp(goal.current.target, alpha);
      controls.current.update();
      if (camera.position.distanceTo(goal.current.eye) < 0.006)
        goal.current = null;
      else invalidate();
    } else if (
      controls.current &&
      state.mode === "Print demo" &&
      !state.selected &&
      ["Nozzle", "Object"].includes(state.printCamera)
    ) {
      const frame = samplePattern(time.current, state.printModel);
      const next =
        state.printCamera === "Nozzle"
          ? new Vector3(frame.x, NOZZLE_Y, frame.z)
          : new Vector3(
              0,
              frame.baseY +
                ((frame.active.layer + 1) *
                  getPrintPattern(state.printModel).layerHeight) /
                  2,
              0,
            );
      const delta = next
        .sub(controls.current.target)
        .multiplyScalar(state.reducedMotion ? 1 : 1 - Math.exp(-dt * 5));
      controls.current.target.add(delta);
      camera.position.add(delta);
      controls.current.update();
      if (delta.length() > 0.0001) invalidate();
    }
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.1}
      maxDistance={46}
      maxPolarAngle={Math.PI * 0.97}
      onStart={() => {
        goal.current = null;
      }}
    />
  );
}
