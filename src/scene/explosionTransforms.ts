import type { Part, Vec3 } from "../data/components";
function progress(part: Part, amount: number) {
  const end = part.stageEnd ?? 1;
  const t = Math.min(1, Math.max(0, (amount - part.stage) / (end - part.stage)));
  return t * t * (3 - 2 * t);
}
/** Swing, in radians about Y, for parts that open on a hinge. */
export function explodedSwing(part: Part, amount: number) {
  return part.hinge ? part.hinge.angle * progress(part, amount) : 0;
}
export function explodedPosition(part: Part, amount: number): Vec3 {
  const e = progress(part, amount);
  const p = part.position.map((v, i) => v + part.explode[i] * e) as Vec3;
  if (part.hinge) {
    // Keep the hinge edge, not the panel centre, on its path.
    const a = explodedSwing(part, amount),
      x = part.hinge.x;
    p[0] += x - Math.cos(a) * x;
    p[2] += Math.sin(a) * x;
  }
  return p;
}
