import type { Part, Vec3 } from "../data/components";
import type { ViewerState } from "./types";

type Pose = Pick<ViewerState, "explosion" | "mode" | "doorOpen">;

/**
 * Offsets for the toolhead's own exploded view. It opens along its assembly
 * axis (front to back), with the hot parts dropped to a second row.
 */
export const toolheadLayout: Record<string, Vec3> = {
  "tool-fans": [0, 0.1, -3.3],
  "tool-pcb": [0, 0.35, -2.3],
  carriage: [0, 0, -1.35],
  "filament-sensor": [0, 1.0, 0],
  extruders: [0, 0.1, 0.15],
  cutter: [0, 0.1, 1.45],
  "tool-cover": [0, 0.1, 3.1],
  "nozzle-camera": [0, -1.3, -2.5],
  "temperature-sensors": [0, -1.55, -1.75],
  heater: [0, -1.4, -0.95],
  lift: [0, -1.35, -0.1],
  "hotend-left": [-0.12, -1.35, 0.75],
  "hotend-right": [0.12, -1.35, 0.75],
  ducts: [0, -1.2, 2.0],
  "toolhead-camera": [0.25, -1.2, 2.9],
};
/** Everything that rides on the shared carriage. */
export const toolIds = new Set(Object.keys(toolheadLayout));

const ease = (t: number) => t * t * (3 - 2 * t);
function progress(part: Part, amount: number) {
  const end = part.stageEnd ?? 1;
  return ease(Math.min(1, Math.max(0, (amount - part.stage) / (end - part.stage))));
}
/** Swing, in radians about Y, for parts that open on a hinge. */
export function explodedSwing(part: Part, pose: Pose) {
  if (!part.hinge) return 0;
  return part.hinge.angle * (pose.doorOpen ? 1 : progress(part, pose.explosion));
}
export function explodedPosition(part: Part, pose: Pose): Vec3 {
  const own = pose.mode === "Toolhead" ? toolheadLayout[part.id] : undefined;
  if (own) return part.position.map((v, i) => v + own[i] * ease(pose.explosion)) as Vec3;
  const e = progress(part, pose.explosion);
  const p = part.position.map((v, i) => v + part.explode[i] * e) as Vec3;
  if (part.hinge) {
    // Keep the hinge edge, not the panel centre, on its path.
    const a = explodedSwing(part, pose),
      x = part.hinge.x;
    p[0] += x - Math.cos(a) * x;
    p[2] += Math.sin(a) * x;
  }
  return p;
}
