import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { parts } from "../data/components";
import { explodedPosition, toolIds } from "./explosionTransforms";
import { backdrops } from "./Studio";
import type { ViewerState } from "./types";

/** Dashed assembly lines from each separated part back to where it belongs. */
export function Guides({ state }: { state: ViewerState }) {
  const { explosion, hidden, isolate, showAMS, selected, mode, doorOpen } = state;
  const geometry = useMemo(() => {
    const points: number[] = [];
    for (const part of parts) {
      if (
        hidden.includes(part.id) ||
        (mode === "Toolhead" && !toolIds.has(part.id)) ||
        (part.id === "ams" && !showAMS) ||
        (isolate.length > 0 && !isolate.includes(part.id)) ||
        (selected && selected !== part.id)
      )
        continue;
      const to = explodedPosition(part, { explosion, mode, doorOpen });
      if (Math.hypot(...to.map((v, i) => v - part.position[i])) > 0.3)
        points.push(...part.position, ...to);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    const distances = new Float32Array(points.length / 3);
    for (let i = 0; i < distances.length; i += 2)
      distances[i + 1] = Math.hypot(
        points[i * 3 + 3] - points[i * 3],
        points[i * 3 + 4] - points[i * 3 + 1],
        points[i * 3 + 5] - points[i * 3 + 2],
      );
    g.setAttribute("lineDistance", new THREE.BufferAttribute(distances, 1));
    return g;
  }, [explosion, hidden, isolate, showAMS, selected, mode, doorOpen]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} frustumCulled={false} raycast={() => null}>
      <lineDashedMaterial
        color={backdrops[state.backdrop].grid}
        dashSize={0.12}
        gapSize={0.09}
        transparent
        opacity={Math.min(1, state.explosion * 2) * 0.55}
        depthWrite={false}
      />
    </lineSegments>
  );
}
