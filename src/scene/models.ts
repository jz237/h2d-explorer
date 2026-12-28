import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { parts, type Vec3 } from "../data/components";
import { gearShape, hole, Kit, polygon, rect, slot, type Pt } from "./kit";
import { rng, type Finish } from "./materials";

// Original parametric reconstruction. Coordinates use 100 mm per scene unit.
// Only the outer envelope and explicitly sourced dimensions are dimensional
// references; every contour, fastener and internal layout is illustrative.

/** World positions of the three guide-rod / leadscrew sets (x, z). */
const Z_SETS: Pt[] = [
  [-1.97, 1.75],
  [1.97, 1.75],
  [0, -2.01],
];
const both = [-1, 1] as const;
const TAU = Math.PI * 2;

const builders: Record<string, (k: Kit) => void> = {
  frame(k) {
    // Base pan with a recessed chamber floor, inside the wrap-around side shells.
    k.plate("powder", rect(4.76, 4.98, 0.32), 0.42, [0, -2.87, 0], "y", 0.03);
    k.box("blackAnodized", [4.3, 0.03, 4.5], [0, -2.645, 0]);
    for (let i = 0; i < 9; i++) k.box("black", [3.5, 0.012, 0.05], [0, -2.628, -1.6 + i * 0.4]);
    k.box("powder", [4.06, 0.42, 0.12], [0, -2.87, 2.505], 0.03);
    for (let i = 0; i < 22; i++) k.box("gloss", [0.09, 0.022, 0.012], [-1.47 + i * 0.14, -2.93, 2.562], 0);
    // Top deck: a wide charcoal ring with rounded corners, and its inner lining.
    const deck = rect(4.8, 5.02, 0.33);
    deck.holes.push(slot(3.96, 3.96, 0, 0, 0.1));
    k.plate("powder", deck, 0.09, [0, 3.03, 0], "y", 0.012, 14);
    for (const s of both) {
      k.box("powder", [4.5, 0.58, 0.08], [0, 2.7, s * 2.4], 0.02);
      k.box("powder", [0.08, 0.58, 4.6], [s * 2.31, 2.7, 0], 0.02);
      k.box("blackAnodized", [0.05, 0.06, 4.2], [s * 2.1, 2.6, 0]);
    }
    for (const x of both)
      for (const z of both) {
        k.box("blackAnodized", [0.19, 5.6, 0.19], [x * 2.2, 0.1, z * 2.34], 0.03);
        for (const y of [-2.42, 2.4]) k.screw([x * 2.1, y, z * 2.34], x > 0 ? "-x" : "x");
        k.plate("blackAnodized", polygon([[0, 0], [-x * 0.42, 0], [0, -0.42]]), 0.05, [x * 2.2, 2.56, z * 2.25], "z", 0.008);
        k.cyl("rubber", 0.21, 0.12, [x * 1.95, -3.12, z * 2], "y", 0.24);
      }
    // Black inner back wall, split round the rear Z screw.
    for (const [x, w] of [[-1.17, 1.76], [1.26, 1.58]] as Pt[]) {
      k.box("black", [w, 2.0, 0.03], [x, -1.64, -1.985], 0.008);
      for (let i = 0; i < 12; i++) k.box("satin", [0.03, 1.7, 0.02], [x - w * 0.42 + (i * w * 0.84) / 11, -1.64, -1.965], 0.006);
    }
    // Glossy fascia above the door; the touchscreen sits in its left third.
    k.box("gloss", [4.06, 0.72, 0.05], [0, 2.7, 2.545], 0.012);
    k.decal(["Bambu", "Lab"], [1.04, 2.84, 2.5715], 0.36, { color: "#c9ced0", ratio: 1.9 });
    k.decal(["H2D"], [1.56, 2.84, 2.5715], 0.62, { color: "#d5d9da", ratio: 3.1 });
    // Round power button on the deck, front right.
    k.tubeRing("gloss", 0.125, 0.008, [1.98, 3.078, 2.27]);
    k.cyl("satin", 0.115, 0.02, [1.98, 3.072, 2.27]);
    // Lighting: a diffuser strip in an aluminium channel.
    k.box("anodized", [4.0, 0.05, 0.11], [0, 2.5, 2.27], 0.01);
    k.box("led", [3.8, 0.02, 0.06], [0, 2.47, 2.265], 0);
  },

  door(k) {
    k.plate("tint", rect(4.02, 4.92, 0.06), 0.045, [0, -0.06, 0], "z", 0.012);
    // Printed border on the inner face, and a compression gasket.
    const border = rect(4.0, 4.9, 0.05);
    border.holes.push(slot(3.78, 4.66, 0, 0, 0.06));
    k.plate("gloss", border, 0.008, [0, -0.06, -0.028], "z", 0);
    const gasket = rect(3.84, 4.72, 0.06);
    gasket.holes.push(slot(3.76, 4.64, 0, 0, 0.05));
    k.plate("rubber", gasket, 0.04, [0, -0.06, -0.05], "z", 0.01);
    // Black pull handle at the free edge.
    k.box("satin", [0.17, 0.74, 0.05], [1.82, 0.14, 0.035], 0.025);
    k.box("gloss", [0.09, 0.62, 0.012], [1.83, 0.14, 0.058], 0.006);
    k.box("satin", [0.2, 0.78, 0.05], [1.82, 0.14, -0.045], 0.025);
    // Corner hinges and magnetic catches.
    for (const y of [-2.38, 2.26]) {
      k.box("blackAnodized", [0.36, 0.15, 0.09], [-1.82, y, -0.02], 0.012);
      k.cyl("steel", 0.032, 0.2, [-1.99, y, -0.02]);
      for (const d of both) k.screw([-1.82 + d * 0.1, y, -0.068], "-z", 0.024);
    }
    for (const y of [-2.2, 2.05]) k.box("anodized", [0.1, 0.22, 0.03], [1.93, y, -0.04]);
  },

  "left-panel": (k) => sidePanel(k, -1),
  "right-panel": (k) => sidePanel(k, 1),

  "rear-panel"(k) {
    k.at([0, 0, 0], () => {
      const s = rect(4.06, 5.62, 0.04, 0, 0.27);
      // Louvred exhaust, purge outlet, ventilation and filament inlets.
      s.holes.push(slot(1.2, 1.26, -1.1, -0.05, 0.03), slot(0.66, 0.62, 0.85, -0.2, 0.04));
      for (let i = 0; i < 10; i++) s.holes.push(slot(1.15, 0.04, 1.2, -1.95 + i * 0.1));
      k.plate("powder", s, 0.06, [0, 0, 0], "z", 0.01, 12);
      k.box("black", [1.35, 1.2, 0.01], [1.2, -1.5, -0.03], 0);
      for (const y of [2.62, 2.28]) {
        k.box("satin", [0.44, 0.17, 0.03], [1.55, y, 0.035], 0.012);
        k.box("orange", [0.3, 0.11, 0.05], [1.53, y, 0.05], 0.05);
        k.cyl("gloss", 0.036, 0.02, [1.45, y, 0.075], "z");
      }
      k.decal(["RIGHT EXTRUDER"], [0.98, 2.62, 0.032], 0.52, { color: "#d99b3f", ratio: 8 });
      k.decal(["LEFT EXTRUDER"], [0.98, 2.28, 0.032], 0.52, { color: "#d99b3f", ratio: 8 });
      // Data sockets for filament accessories.
      for (const y of [2.6, 2.36]) k.box("gloss", [0.1, 0.13, 0.02], [0.45, y, 0.03], 0.004);
      const pull = rect(0.42, 0.2, 0.09);
      pull.holes.push(slot(0.3, 0.1, 0, 0, 0.05));
      k.plate("satin", pull, 0.03, [-0.4, 2.42, 0.035]);
      // Warning labels.
      for (const x of [-1.72, -0.12]) {
        k.plate("orange", polygon([[-0.11, -0.09], [0.11, -0.09], [0, 0.1]]), 0.004, [x, 1.0, 0.032], "z", 0);
        k.box("gloss", [0.018, 0.075, 0.003], [x, 0.99, 0.0355], 0);
        k.box("gloss", [0.018, 0.018, 0.003], [x, 0.93, 0.0355], 0);
      }
      k.decal(["HOT SURFACES AND MOVING PARTS INSIDE", "SWITCH OFF AND UNPLUG BEFORE SERVICE"], [-0.92, 1.0, 0.0325], 1.2, { color: "#b9bfc1", ratio: 8 });
      // Power inlet, rocker switch and rating label.
      const inlet = rect(0.48, 0.36, 0.03);
      inlet.holes.push(slot(0.32, 0.24, 0, 0, 0.05));
      k.plate("black", inlet, 0.07, [-1.7, -2.2, 0.03]);
      k.box("gloss", [0.34, 0.26, 0.01], [-1.7, -2.2, -0.02], 0);
      for (const [x, y] of [[-0.07, -0.03], [0.07, -0.03], [0, 0.05]] as Pt[]) k.box("steel", [0.018, 0.05, 0.05], [-1.7 + x, -2.2 + y, 0.01], 0);
      k.box("black", [0.24, 0.36, 0.05], [-1.25, -2.2, 0.045]);
      k.box("wireRed", [0.15, 0.25, 0.04], [-1.25, -2.2, 0.07], 0.01, [0.14, 0, 0]);
      k.box("label", [0.9, 0.42, 0.004], [-0.4, -2.2, 0.033], 0);
      k.decal(["H2D  EDUCATIONAL MODEL", "NOT A RATING PLATE", "SEE THE UNIT'S OWN LABEL"], [-0.4, -2.2, 0.0375], 0.82, { color: "#33393c", ratio: 2.2 });
      for (const x of both) for (const y of [-2.35, -1.1, 0.6, 1.7, 2.9]) k.screw([x * 1.92, y, 0.03], "z", 0.028);
      for (const x of [-0.95, 0, 0.7]) for (const y of [1.55, 2.0]) k.screw([x, y, 0.03], "z", 0.026);
    }, [0, Math.PI, 0]);
  },

  top(k) {
    k.plate("tint", rect(4.08, 4.1, 0.1), 0.05, [0, 0.02, 0], "y", 0.012);
    const border = rect(4.06, 4.08, 0.1);
    border.holes.push(slot(3.62, 3.6, 0, 0, 0.08));
    k.plate("gloss", border, 0.008, [0, -0.01, 0], "y", 0);
    const trim = rect(4.14, 4.16, 0.13);
    trim.holes.push(slot(4.08, 4.1, 0, 0, 0.1));
    k.plate("blackAnodized", trim, 0.07, [0, 0.012, 0], "y", 0.01);
    // Matt grip strip along the front, and seating pads.
    k.box("satin", [4.12, 0.03, 0.24], [0, 0.055, 1.95], 0.012);
    for (const x of both) for (const z of both) k.box("rubber", [0.3, 0.02, 0.05], [x * 1.6, -0.028, z * 1.94]);
  },

  display(k) {
    k.box("satin", [1.2, 0.7, 0.13], [0, 0, -0.01], 0.04);
    k.plate("gloss", rect(1.18, 0.68, 0.035), 0.02, [0, 0, 0.065], "z", 0.006);
    k.add("screen", new THREE.PlaneGeometry(1.06, 0.6), [0, 0, 0.0765]);
    k.plate("powder", rect(0.7, 0.4, 0.05), 0.06, [0, -0.02, -0.1]);
    k.cyl("blackAnodized", 0.035, 0.62, [0, -0.24, -0.11], "x");
    k.tube("kapton", [[0.18, -0.2, -0.13], [0.18, -0.42, -0.2], [0.2, -0.5, -0.34]], 0.012, 14);
    for (const x of both) for (const y of both) k.screw([x * 0.28, y * 0.13 - 0.02, -0.13], "-z", 0.026);
  },

  "x-rail"(k) {
    // Hollow aluminium beam.
    const beam = rect(0.22, 0.27, 0.03);
    beam.holes.push(slot(0.13, 0.085, 0, 0.065, 0.02), slot(0.13, 0.085, 0, -0.065, 0.02));
    k.plate("blackAnodized", beam, 4.02, [0, 0, 0], "x", 0.006);
    // Ground-steel guide with side raceways and counterbored fixings.
    const rail = polygon([
      [-0.045, -0.062], [0.045, -0.062], [0.045, -0.022], [0.028, -0.006],
      [0.028, 0.006], [0.045, 0.022], [0.045, 0.062], [-0.045, 0.062],
    ]);
    k.plate("steel", rail, 3.9, [0, 0, 0.157], "x", 0.002);
    for (let i = 0; i < 16; i++) {
      k.cyl("chip", 0.03, 0.006, [-1.83 + i * 0.244, 0, 0.202], "z");
      k.cyl("steel", 0.02, 0.008, [-1.83 + i * 0.244, 0, 0.2025], "z", 0.02, 6);
    }
    for (const y of both) {
      k.box("rubber", [4.0, 0.075, 0.018], [0, y * 0.185, 0.1], 0);
      for (let i = 0; i < 88; i++) k.box("rubber", [0.022, 0.07, 0.014], [-1.97 + i * 0.0453, y * 0.185, 0.085], 0);
    }
    for (const x of both) {
      // End blocks: bearing housing, two idlers, clamp screws.
      k.box("blackAnodized", [0.36, 0.17, 0.62], [x * 2.02, -0.075, 0], 0.03);
      k.box("blackAnodized", [0.3, 0.12, 0.42], [x * 1.94, -0.2, 0], 0.03);
      k.cyl("anodized", 0.13, 0.66, [x * 2.02, 0.12, 0], "z");
      k.cyl("rubber", 0.1, 0.672, [x * 2.02, 0.12, 0], "z");
      for (const z of both) {
        k.screw([x * 2.14, 0.012, z * 0.24], "y", 0.028);
        k.pulley([x * 1.8, z * 0.185, 0.12], 0.075, 0.08, "y", false);
      }
    }
  },

  "y-rods"(k) {
    for (const x of both) {
      k.cyl("steel", 0.069, 4.36, [x * 2.02, 0, 0], "z");
      for (const z of both) {
        // Split clamp mounts.
        const clamp = rect(0.27, 0.27, 0.05);
        clamp.holes.push(hole(0.07, 0, 0.01));
        k.plate("cast", clamp, 0.17, [x * 2.02, 0, z * 2.12], "z", 0.012);
        k.box("gloss", [0.012, 0.07, 0.176], [x * 2.02, 0.1, z * 2.12], 0);
        k.screw([x * 2.16, 0.095, z * 2.12], x > 0 ? "x" : "-x", 0.025);
        k.box("cast", [0.16, 0.06, 0.34], [x * 2.08, -0.12, z * 2.12]);
      }
    }
  },

  belts(k) {
    for (const [y, inset] of [[0.075, 0], [-0.075, 0.05]] as Pt[]) {
      const a = 1.94 - inset,
        z = 2.05;
      k.belt([[-a, -z + 0.13], [-a + 0.13, -z], [a - 0.13, -z], [a, -z + 0.13], [a, z - 0.13], [a - 0.13, z], [-a + 0.13, z], [-a, z - 0.13]], y);
      for (const x of both)
        for (const s of both) k.pulley([x * (a - 0.13), y, s * (z - 0.13)], 0.115, 0.09, "y", s < 0);
    }
    for (const x of both) {
      k.plate("cast", rect(0.44, 0.44, 0.1), 0.045, [x * 1.81, 0.185, 1.92], "y", 0.01);
      k.screw([x * 1.81, 0.215, 1.92], "y", 0.05);
      k.tube("steel", [[x * 1.62, 0.17, 1.86], [x * 1.62, 0.17, 1.5]], 0.02, 6);
    }
  },

  motors(k) {
    for (const x of both)
      k.at([x * 1.76, 0, 0], () => {
        const body = polygon([[-0.24, -0.19], [-0.19, -0.24], [0.19, -0.24], [0.24, -0.19], [0.24, 0.19], [0.19, 0.24], [-0.19, 0.24], [-0.24, 0.19]]);
        k.plate("blackAnodized", body, 0.3, [0, -0.01, 0], "y", 0.004);
        for (let i = 0; i < 9; i++) k.plate("gloss", body, 0.004, [0, -0.13 + i * 0.03, 0], "y", 0);
        for (const y of [-0.2, 0.18]) k.plate("blackAnodized", body, 0.085, [0, y, 0], "y", 0.012);
        k.cyl("blackAnodized", 0.12, 0.03, [0, 0.235, 0]);
        k.cyl("steel", 0.028, 0.3, [0, 0.35, 0]);
        k.pulley([0, 0.36, 0], 0.085, 0.09);
        for (const a of both) for (const b of both) k.screw([a * 0.17, 0.222, b * 0.17], "y", 0.024);
        k.box("white", [0.16, 0.07, 0.07], [0, -0.2, -0.265]);
        k.tube("wireBlack", [[0, -0.2, -0.29], [0, -0.32, -0.33], [-x * 0.15, -0.6, -0.33]], 0.022, 16);
        k.box("label", [0.26, 0.17, 0.003], [0, 0, 0.243], 0);
        k.decal(["XY DRIVE", x < 0 ? "B" : "A"], [0, 0, 0.246], 0.22, { color: "#333a3e", ratio: 1.8 });
      });
  },

  carriage(k) {
    const plate = rect(1.34, 0.44, 0.07);
    plate.holes.push(slot(0.26, 0.16, -0.42, 0, 0.04), slot(0.26, 0.16, 0.42, 0, 0.04));
    k.plate("anodized", plate, 0.07, [0, 0, 0.12], "z", 0.012);
    // Recirculating bearing block with end caps and wipers.
    k.box("steel", [0.42, 0.24, 0.12], [0, 0.05, 0.02], 0.008);
    for (const x of both) {
      k.box("clip", [0.035, 0.225, 0.112], [x * 0.228, 0.05, 0.02], 0.008);
      k.box("rubber", [0.012, 0.21, 0.1], [x * 0.251, 0.05, 0.02], 0);
      for (const y of both) k.screw([x * 0.15, y * 0.1 + 0.03, 0.155], "z", 0.027);
      // Belt clamps.
      k.box("cast", [0.2, 0.13, 0.14], [x * 0.55, 0.16, 0.03], 0.02);
      k.screw([x * 0.55, 0.16, 0.158], "z", 0.03);
      k.cyl("steel", 0.035, 0.08, [x * 0.56, -0.15, 0.17], "z");
    }
  },

  "tool-cover"(k) {
    // One clear smoked shell: rounded front, open back.
    const r = 0.17, a = 0.68, f = 0.27, path: Pt[] = [[-a, -0.34]];
    for (let i = 0; i <= 10; i++) { const t = (i / 10) * (Math.PI / 2); path.push([-a + r - Math.cos(t) * r, f - r + Math.sin(t) * r]); }
    for (let i = 0; i <= 10; i++) { const t = (i / 10) * (Math.PI / 2); path.push([a - r + Math.sin(t) * r, f - r + Math.cos(t) * r]); }
    path.push([a, -0.34]);
    k.wall("smoke", path, -0.4, 0.86, 0.035);
    const cap = new THREE.Shape(path.map(([x, z]) => new THREE.Vector2(x, -z)));
    k.plate("smoke", cap, 0.035, [0, 0.877, 0], "y", 0.012);
    // Dark metal sill below, black seating rim behind.
    k.wall("gunmetal", path.map(([x, z]) => [x * 1.004, z * 1.004] as Pt), -0.5, -0.405, 0.05);
    for (const x of both) {
      k.box("satin", [0.05, 1.3, 0.05], [x * 0.655, 0.2, -0.345], 0.015);
      k.cyl("steel", 0.035, 0.03, [x * 0.6, -0.3, -0.33], "z");
      k.cyl("steel", 0.035, 0.03, [x * 0.6, 0.7, -0.33], "z");
    }
    k.box("satin", [1.32, 0.05, 0.05], [0, 0.85, -0.345], 0.015);
    k.decal(["Bambu Lab"], [0, -0.24, 0.274], 0.92, { color: "#eef1f1", ratio: 5 });
  },

  extruders(k) {
    // Gearbox shell with two drive stages behind a die-cast face.
    k.box("blackAnodized", [1.2, 0.98, 0.36], [0, 0.16, -0.02], 0.05);
    const face = new THREE.Shape();
    face.moveTo(-0.56, -0.33);
    face.lineTo(0.56, -0.33);
    face.lineTo(0.6, -0.24);
    face.lineTo(0.6, 0.62);
    face.lineTo(0.5, 0.76);
    face.quadraticCurveTo(0, 0.92, -0.5, 0.76);
    face.lineTo(-0.6, 0.62);
    face.lineTo(-0.6, -0.24);
    face.closePath();
    for (const x of both) {
      // Gear windows, release-lever windows, adjustment slots.
      const kidney = new THREE.Path();
      kidney.absellipse(x * 0.24, 0.2, 0.15, 0.17, 0, TAU, true, 0);
      face.holes.push(kidney);
      const w: Pt[] = [[x * 0.1, 0.5], [x * 0.38, 0.44], [x * 0.46, 0.62], [x * 0.14, 0.74]];
      face.holes.push(new THREE.Path(w.map(([a, b]) => new THREE.Vector2(a, b))));
      face.holes.push(slot(0.045, 0.3, x * 0.51, 0.02, 0.02), slot(0.04, 0.1, x * 0.13, -0.05, 0.02));
    }
    face.holes.push(slot(0.05, 0.2, 0, -0.17, 0.02));
    k.plate("gunmetal", face, 0.05, [0, 0, 0.32], "z", 0.01, 16);
    // Raised ribs and central pivot.
    for (const x of both) k.box("gunmetal", [0.06, 0.42, 0.06], [x * 0.43, -0.02, 0.36], 0.015);
    k.plate("gunmetal", polygon([[-0.36, -0.12], [-0.28, -0.03], [0.28, -0.03], [0.36, -0.12], [0.36, -0.15], [-0.36, -0.15]]), 0.03, [0, 0, 0.352], "z", 0.006);
    k.cyl("gunmetal", 0.085, 0.05, [0, 0.27, 0.355], "z");
    k.cyl("satin", 0.055, 0.054, [0, 0.27, 0.36], "z");
    k.screw([0, 0.09, 0.352], "z", 0.045, "steel");
    k.screw([0, 0.0, 0.352], "z", 0.03);
    for (const x of both) {
      k.plate("steel", gearShape(30, 0.165, 0.02, 0.05), 0.05, [x * 0.27, 0.2, 0.235], "z", 0.003);
      k.plate("brass", gearShape(16, 0.08, 0.014, 0.02), 0.07, [x * 0.27, 0.2, 0.285], "z", 0.003);
      k.plate("steel", gearShape(16, 0.07, 0.013, 0.02), 0.06, [x * 0.14, 0.2, 0.28], "z", 0.003);
      k.cyl("steel", 0.024, 0.16, [x * 0.27, 0.2, 0.25], "z");
      // White release arms seen through the upper windows.
      k.box("white", [0.09, 0.24, 0.05], [x * 0.3, 0.6, 0.24], 0.02, [0, 0, -x * 0.35]);
      k.cyl("steel", 0.03, 0.03, [x * 0.28, 0.6, 0.275], "z");
      // Brushless servo cans at the back.
      k.cyl("satin", 0.21, 0.14, [x * 0.32, -0.08, -0.27], "z");
      k.cyl("anodized", 0.18, 0.03, [x * 0.32, -0.08, -0.35], "z");
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        k.box("copper", [0.045, 0.06, 0.03], [x * 0.32 + Math.cos(a) * 0.125, -0.08 + Math.sin(a) * 0.125, -0.355], 0.008, [0, 0, a]);
      }
      // Filament inlets: white collars with black push-fit collets.
      k.cyl("white", 0.1, 0.1, [x * 0.29, 0.68, 0]);
      k.cyl("black", 0.07, 0.05, [x * 0.29, 0.745, 0]);
      k.cyl("steel", 0.05, 0.14, [x * 0.24, -0.37, 0.12]);
      for (const y of [-0.27, 0.36, 0.63]) k.screw([x * 0.53, y, 0.345], "z", 0.03);
    }
    k.decal(["L  EXTRUDER"], [-0.3, 0.385, 0.347], 0.3, { color: "#dfe3e4", ratio: 6 });
    k.decal(["EXTRUDER  R"], [0.3, 0.385, 0.347], 0.3, { color: "#dfe3e4", ratio: 6 });
  },

  "hotend-left": (k) => hotend(k),
  "hotend-right": (k) => hotend(k),

  lift(k) {
    k.box("cast", [0.1, 0.56, 0.07], [0, 0, -0.03], 0.015);
    k.box("steel", [0.05, 0.52, 0.035], [0, 0, 0.022], 0.004);
    k.box("steel", [0.12, 0.17, 0.06], [0, 0.02, 0.05], 0.008);
    for (const y of both) k.box("clip", [0.112, 0.018, 0.055], [0, 0.02 + y * 0.094, 0.05], 0);
    for (const y of [-0.22, 0.22]) k.screw([0, y, 0.044], "z", 0.018);
    k.plate("anodized", polygon([[-0.05, 0.02], [0.24, 0.02], [0.24, -0.14], [0.1, -0.14], [-0.05, -0.04]]), 0.045, [0, 0, 0.105]);
    k.thread("steel", 0.032, 0.22, 0.032, [-0.075, 0.14, 0.02], 0.013);
    // Swinging flow-blocker arm.
    k.cyl("brass", 0.045, 0.07, [0.02, -0.27, 0.05]);
    k.box("steel", [0.09, 0.022, 0.32], [0.05, -0.31, 0.18], 0.006, [0, 0.18, 0]);
    k.cyl("silicone", 0.055, 0.035, [0.08, -0.295, 0.32]);
  },

  heater(k) {
    for (const x of both)
      k.at([x * 0.24, 0, 0], () => {
        k.box("copper", [0.24, 0.19, 0.07], [0, 0, 0.04], 0.012);
        k.box("ceramic", [0.2, 0.15, 0.03], [0, 0, -0.012], 0.006);
        for (let i = 0; i < 5; i++) k.box("cast", [0.17, 0.008, 0.006], [0, -0.05 + i * 0.025, -0.029], 0);
        for (const s of both) {
          k.box("steel", [0.018, 0.2, 0.12], [s * 0.128, 0.005, 0.02], 0.004);
          k.tube(s < 0 ? "wireRed" : "wireWhite", [[s * 0.05, 0.07, -0.02], [s * 0.05, 0.24, -0.07], [s * 0.04, 0.46, -0.07]], 0.013, 20);
        }
        k.cyl("ceramic", 0.024, 0.06, [0.06, -0.05, 0.085], "x");
        k.screw([0, 0.05, 0.078], "z", 0.02);
      });
  },

  "tool-fans"(k) {
    // Rear cooling module: light housing around one large round blower.
    k.at([0, 0, 0], () => {
      const s = rect(0.98, 0.98, 0.12);
      s.holes.push(hole(0.37, 0, -0.04));
      k.plate("shell", s, 0.34, [0, 0, 0], "z", 0.03, 24);
      k.tubeRing("satin", 0.375, 0.018, [0, -0.04, 0.165], "z");
      k.fan([0, -0.04, 0.07], 0.325, "z", 0.12);
      k.cyl("satin", 0.39, 0.03, [0, -0.04, -0.13], "z");
      for (const r of [0.13, 0.23, 0.31]) k.tubeRing("satin", r, 0.007, [0, -0.04, 0.155], "z");
      for (let i = 0; i < 3; i++) k.box("satin", [0.7, 0.012, 0.012], [0, -0.04, 0.152], 0, [0, 0, (i / 3) * Math.PI]);
      for (const x of both) k.screw([x * 0.4, 0.41, 0.17], "z", 0.03);
      k.box("shell", [0.7, 0.05, 0.24], [0, 0.5, -0.02], 0.02);
      k.box("satin", [0.6, 0.16, 0.24], [0, -0.55, -0.02], 0.03);
    }, [0, Math.PI, 0]);
    k.tube("wireBlack", [[0.2, 0.44, 0.1], [0.28, 0.56, 0.12], [0.2, 0.62, 0.2]], 0.016, 16);
  },

  ducts(k) {
    // A black U-shaped duct: one arm either side of the nozzles.
    for (const x of both) {
      k.box("satin", [0.19, 0.5, 0.3], [x * 0.52, 0.1, 0.06], 0.075);
      k.box("satin", [0.13, 0.16, 0.24], [x * 0.475, -0.17, 0.04], 0.05, [0, 0, -x * 0.4]);
      for (let i = 0; i < 5; i++) k.box("black", [0.012, 0.02, 0.18], [x * (0.415 + i * 0.004), -0.2 + i * 0.028, 0.04], 0, [0, 0, -x * 0.4]);
      k.add("satin", duct([x * 0.45, 0.3, -0.62], [x * 0.52, 0.1, -0.05], 0.2, 0.18, 0.16, 0.2, x * 0.05));
      k.screw([x * 0.52, 0.27, 0.212], "z", 0.022);
    }
    k.box("satin", [1.12, 0.12, 0.2], [0, 0.32, -0.62], 0.04);
  },

  bed(k) {
    // Cast aluminium bed with rear and front locating lips.
    const base = polygon([[-1.86, 1.8], [1.86, 1.8], [1.89, 1.76], [1.89, -1.5], [1.97, -1.62], [1.97, -1.86], [1.93, -1.9], [-1.93, -1.9], [-1.97, -1.86], [-1.97, -1.62], [-1.89, -1.5], [-1.89, 1.76]]);
    k.plate("shell", base, 0.075, [0, 0.07, 0], "y", 0.012);
    k.box("shell", [3.9, 0.12, 0.05], [0, 0.03, 1.885], 0.015);
    // Magnetic sheet with calibration markers.
    k.plate("sheet", rect(3.66, 3.5, 0.05), 0.014, [0, 0.112, 0], "y", 0.003);
    const flat: Vec3 = [-Math.PI / 2, 0, 0];
    for (const x of both)
      for (const z of [-1.05, 1.05]) {
        k.box("label", [0.18, 0.002, 0.14], [x * 1.1, 0.1195, z], 0);
        for (const s of both) k.box("gloss", [0.07, 0.002, 0.055], [x * 1.1 + s * 0.037, 0.1205, z + s * 0.029], 0);
      }
    k.decal(["Bambu Lab"], [0, 0.1205, -1.05], 0.75, { color: "#b9bfc1", ratio: 6, rot: flat });
    for (const s of both) k.box("grey", [0.42, 0.002, 0.008], [s * 0.62, 0.1195, -1.05], 0);
    k.decal(["CAUTION  ·  HOT SURFACE  ·  FIT THE BUILD PLATE BEFORE PRINTING"], [0, 0.1205, 1.05], 1.5, { color: "#aeb5b7", ratio: 14, rot: flat });
    // Insulated underside with a printed heating trace.
    k.plate("silicone", rect(3.62, 3.44, 0.06), 0.05, [0, 0.005, 0], "y", 0.01);
    k.plate("kapton", rect(3.3, 3.1, 0.05), 0.012, [0, -0.026, 0], "y", 0.002);
    for (let i = 0; i < 15; i++) {
      k.box("copper", [3.0, 0.004, 0.05], [0, -0.034, -1.4 + i * 0.2], 0);
      if (i < 14) k.box("copper", [0.05, 0.004, 0.24], [i % 2 ? -1.48 : 1.48, -0.034, -1.3 + i * 0.2], 0);
    }
    for (const x of both) for (const z of both) k.screw([x * 1.7, 0.112, z * 1.6], "y", 0.026, "steel");
    // Alignment stops at the rear, a wiping strip, and the power / sensor lead.
    for (const x of both) k.box("shell", [0.34, 0.09, 0.05], [x * 1.25, 0.125, -1.79], 0.012);
    k.box("satin", [0.42, 0.07, 0.07], [0, 0.11, -1.83]);
    k.box("brushed", [0.5, 0.05, 0.07], [0.55, 0.115, -1.83], 0.004);
    k.box("satin", [0.42, 0.09, 0.2], [0.75, -0.04, -1.7]);
    k.tube("wireBlack", [[0.75, -0.06, -1.75], [0.8, -0.2, -1.95], [1.2, -0.5, -2.0]], 0.05, 24, 10);
    k.decal(["MAX BUILD VOLUME  350 × 320 × 325 mm"], [-0.55, 0.04, 1.9115], 1.6, { color: "#3f474b", ratio: 15 });
  },

  plate(k) {
    // Spring steel: two grip corners at the front, open between them.
    const pts: Pt[] = [
      [-1.85, 1.72], [-1.82, 1.75], [-1.42, 1.75], [-1.38, 1.71], [1.38, 1.71], [1.42, 1.75], [1.82, 1.75], [1.85, 1.72],
      [1.85, -1.85], [1.82, -1.88], [0.76, -1.88], [0.64, -1.75], [-0.64, -1.75], [-0.76, -1.88], [-1.82, -1.88], [-1.85, -1.85],
    ];
    k.plate("pei", polygon(pts.reverse()), 0.022, [0, 0, 0], "y", 0.004);
    const flat: Vec3 = [-Math.PI / 2, 0, 0],
      ink = { color: "#f0e9d6", weight: 500, rot: flat };
    for (const x of both) {
      k.box("label", [0.22, 0.002, 0.07], [x * 1.7, 0.0115, 1.825], 0);
      k.box("pei", [0.02, 0.003, 0.08], [x * 1.7, 0.012, 1.825], 0, [0, x * 0.5, 0]);
    }
    k.decal(["PLA · ABS · PETG"], [-1.2, 0.0125, 1.822], 0.6, { ...ink, ratio: 9 });
    k.decal(["HOT SURFACE"], [1.2, 0.0125, 1.822], 0.5, { ...ink, ratio: 8 });
    k.decal(["Textured PEI Plate"], [-1.78, 0.0125, 0.1], 1.1, { ...ink, ratio: 11, rot: [-Math.PI / 2, 0, -Math.PI / 2] });
  },

  "bed-frame"(k) {
    const outer = rect(3.5, 3.3, 0.16);
    outer.holes.push(slot(1.34, 2.5, -0.82, 0, 0.14), slot(1.34, 2.5, 0.82, 0, 0.14));
    k.plate("blackAnodized", outer, 0.07, [0, 0, 0], "y", 0.012);
    for (const x of both) k.box("blackAnodized", [0.07, 0.15, 3.1], [x * 1.7, -0.05, 0], 0.012);
    for (const z of both) k.box("blackAnodized", [3.2, 0.15, 0.07], [0, -0.05, z * 1.58], 0.012);
    // Status light bar under the front edge.
    k.box("blackAnodized", [3.3, 0.13, 0.07], [0, -0.05, 1.665], 0.015);
    k.box("ledBlue", [3.1, 0.05, 0.02], [0, -0.05, 1.702], 0.008);
    // Arms out to each guide rod, with a linear bearing and brass nut.
    Z_SETS.forEach(([x, wz]) => {
      const z = wz - 0.2,
        front = x !== 0;
      k.box("cast", front ? [0.62, 0.1, 0.34] : [0.62, 0.1, 0.72], front ? [x * 0.93, -0.03, z - 0.04] : [0.06, -0.03, z + 0.22], 0.025);
      k.cyl("anodized", 0.105, 0.36, [x, -0.03, z]);
      k.cyl("rubber", 0.08, 0.372, [x, -0.03, z]);
      k.cyl("brass", 0.115, 0.05, [x + 0.17, 0.04, z]);
      k.cyl("brass", 0.078, 0.22, [x + 0.17, -0.06, z]);
    });
  },

  "z-rods"(k) {
    for (const [x, z] of Z_SETS) {
      k.cyl("steel", 0.059, 4.86, [x, 0, z]);
      k.thread("steel", 0.056, 4.66, 0.08, [x + 0.17, -0.02, z]);
      // Lower bearing seat, stepper and coupling.
      k.box("cast", [0.5, 0.12, 0.34], [x + 0.08, -2.31, z], 0.025);
      k.cyl("steel", 0.1, 0.05, [x + 0.17, -2.235, z]);
      k.cyl("anodized", 0.085, 0.17, [x + 0.17, -2.14, z]);
      k.box("gloss", [0.012, 0.1, 0.172], [x + 0.17, -2.14, z], 0);
      // Upper support.
      k.box("cast", [0.42, 0.09, 0.26], [x + 0.08, 2.37, z], 0.02);
      k.cyl("steel", 0.075, 0.03, [x + 0.17, 2.31, z]);
      for (const s of both) k.screw([x + 0.08, 2.42, z + s * 0.08], "y", 0.022);
    }
  },

  "bed-sensors"(k) {
    for (const [x, z] of [[-1.55, 1.3], [1.55, 1.3], [0, -1.3]] as Pt[])
      k.at([x, 0, z], () => {
        const cell = rect(0.4, 0.2, 0.04);
        cell.holes.push(hole(0.045, -0.055), hole(0.045, 0.055));
        k.plate("anodized", cell, 0.1, [0, 0, 0], "z", 0.006, 12);
        k.box("kapton", [0.12, 0.006, 0.07], [0, 0.103, 0], 0);
        k.box("copper", [0.08, 0.003, 0.04], [0, 0.107, 0], 0);
        k.cyl("rubber", 0.07, 0.06, [0.14, 0.13, 0]);
        k.screw([-0.14, 0.105, 0], "y", 0.03);
        k.tube("wireWhite", [[0, 0.1, 0.03], [0.02, 0.03, 0.12], [0.1, -0.08, 0.2]], 0.01, 14);
      });
  },

  ptfe(k) {
    for (const x of both) {
      const y = 0.47 - x * 0.17, // the upper buffer feeds the left side
        path: Vec3[] = [
          [-0.4, y, -2.15],
          [0.15, y + 0.06, -2.05],
          [0.95, 0.5 - x * 0.07, -1.35],
          [0.98 + x * 0.05, 0.53, -0.3],
          [x * 0.29 + 0.3, 0.55, 0.42],
          [x * 0.29, 0.36, 0.52],
          [x * 0.29, 0.15, 0.52],
        ];
      const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
      for (const [f, r] of [["ptfe", 0.041], [x < 0 ? "filamentA" : "filamentB", 0.0175]] as [Finish, number][]) {
        const inner = new Kit("feed");
        // Built outside the merge so the vertex rings can be bent every frame.
        inner.add(f, new THREE.BoxGeometry(0.01, 0.01, 0.01));
        const mesh = inner.build().children[0] as THREE.Mesh;
        mesh.geometry.dispose();
        const g = new THREE.TubeGeometry(curve, 72, r, 10, false);
        (g.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
        mesh.geometry = g;
        mesh.name = "flexible-feed-tube";
        mesh.userData.restPositions = Float32Array.from(g.attributes.position.array);
        mesh.userData.ring = 11;
        mesh.userData.rings = 72;
        mesh.frustumCulled = false;
        k.group.add(mesh);
      }
    }
  },

  ams(k) {
    k.box("powder", [4.56, 0.42, 2.74], [0, -0.61, 0], 0.09);
    k.box("satin", [4.4, 0.06, 2.56], [0, -0.38, 0], 0.02);
    for (const x of both) {
      const cheek = polygon([[-1.3, -0.4], [1.3, -0.4], [1.3, -0.1], [1.02, 0.5], [0.55, 0.83], [-0.55, 0.83], [-1.02, 0.5], [-1.3, -0.1]]);
      k.plate("powder", cheek, 0.12, [x * 2.21, 0, 0], "x", 0.03);
    }
    // Curved smoked lid.
    const lid: Pt[] = [[1.28, -0.38], [1.28, -0.1], [1.0, 0.48], [0.54, 0.8], [-0.54, 0.8], [-1.0, 0.48], [-1.28, -0.1], [-1.28, -0.38]];
    const skin = polygon([...lid, ...lid.map(([z, y]) => [z * 0.972, y * 0.965 - 0.01] as Pt).reverse()]);
    k.plate("glass", skin, 4.28, [0, 0, 0], "x", 0.004);
    for (let i = 0; i < 4; i++) {
      const x = -1.57 + i * 1.05;
      k.at([x, 0.08, 0], () => {
        spool(k, (["spoolGreen", "spoolIvory", "spoolBlue", "spoolRust"] as Finish[])[i]);
      });
      for (const z of both) k.cyl("rubber", 0.09, 0.7, [x, -0.46 + 0.02, z * 0.42], "x");
      k.box("satin", [0.42, 0.14, 0.32], [x, -0.33, 1.06], 0.03);
      k.cyl("clip", 0.045, 0.04, [x, -0.25, 1.06]);
      k.box("ledGreen", [0.14, 0.016, 0.01], [x, -0.52, 1.372], 0);
    }
    k.box("gloss", [0.62, 0.2, 0.02], [1.7, -0.68, 1.37], 0.01);
    k.decal(["24 °C   18 %"], [1.7, -0.68, 1.383], 0.5, { color: "#a8f0bd", ratio: 5 });
    k.decal(["AMS 2 Pro"], [-1.55, -0.68, 1.374], 0.8);
    for (const x of both) for (const z of both) k.box("rubber", [0.4, 0.05, 0.3], [x * 1.8, -0.84, z * 1.0]);
  },

  buffer(k) {
    // Two stacked slack buffers: a sprung orange slider in each open slot.
    k.box("satin", [0.3, 0.62, 0.05], [-0.42, 0, -0.06], 0.015);
    for (const y of both) {
      k.at([0, y * 0.17, 0], () => {
        const s = rect(0.86, 0.29, 0.07);
        s.holes.push(slot(0.5, 0.11, 0.02, 0, 0.03));
        k.plate("satin", s, 0.17, [0, 0, 0.02], "z", 0.02);
        k.box("gloss", [0.56, 0.16, 0.02], [0.02, 0, -0.05], 0);
        k.cyl("steel", 0.014, 0.52, [0.02, 0, 0.03], "x");
        k.box("orange", [0.26, 0.09, 0.08], [-0.05, 0, 0.04], 0.012);
        for (let i = 0; i < 9; i++) k.tubeRing("steel", 0.033, 0.006, [0.1 + i * 0.019, 0, 0.03], "x");
        k.cyl("satin", 0.055, 0.1, [0.46, 0, 0.03], "x");
        k.cyl("black", 0.048, 0.03, [0.52, 0, 0.03], "x");
      });
      k.screw([-0.5, y * 0.24, -0.03], "z", 0.026);
    }
  },

  "filament-sensor"(k) {
    k.add("pcb2", new THREE.BoxGeometry(0.86, 0.19, 0.03), [0, 0, -0.07]);
    for (const x of both) {
      k.box("satin", [0.24, 0.16, 0.16], [x * 0.29, 0, 0.02], 0.025);
      k.cyl("anodized", 0.052, 0.11, [x * 0.29, 0.12, 0]);
      k.cyl("clip", 0.062, 0.018, [x * 0.29, 0.155, 0]);
      k.box("chip", [0.06, 0.05, 0.02], [x * 0.09, 0.01, -0.045], 0.004);
      k.box("ledGreen", [0.02, 0.014, 0.01], [x * 0.09, -0.055, -0.05], 0);
      k.screw([x * 0.4, 0.06, -0.053], "z", 0.02);
    }
  },

  controller: (k) => mainboard(k),

  "tool-pcb"(k) {
    k.add("pcb2", new THREE.BoxGeometry(1.0, 0.5, 0.03));
    for (const s of both) k.box("gold", [1.004, 0.008, 0.004], [0, s * 0.246, 0], 0);
    k.box("chip", [0.17, 0.17, 0.03], [-0.05, 0.02, 0.028], 0.004);
    pins(k, -0.05, 0.02, 0.17, 10);
    k.box("chip", [0.1, 0.08, 0.03], [0.2, 0.1, 0.028], 0.004);
    k.box("chip", [0.08, 0.1, 0.025], [-0.27, -0.05, 0.026], 0.004);
    for (let i = 0; i < 5; i++) connector(k, -0.38 + i * 0.19, -0.19, 0.13, 3, i % 2 ? "white" : "black");
    for (let i = 0; i < 3; i++) connector(k, 0.24 - i * 0.24, 0.195, 0.15, 4, "white");
    passives(k, 0.9, 0.36, 44, 3);
    for (const x of both) k.screw([x * 0.45, 0.2, 0.02], "z", 0.022);
  },

  psu(k) {
    k.box("perforated", [1.44, 0.74, 0.44], [0, 0, 0], 0.012);
    k.box("anodized", [1.46, 0.76, 0.05], [0, 0, -0.21], 0.01);
    k.box("anodized", [0.02, 0.76, 0.46], [-0.725, 0, 0], 0);
    k.box("label", [0.62, 0.42, 0.004], [-0.28, 0.02, 0.223], 0);
    k.decal(["POWER SUPPLY", "SCHEMATIC MODULE", "MAINS VOLTAGE INSIDE"], [-0.28, 0.02, 0.2265], 0.56, { color: "#2c3134", ratio: 1.6 });
    k.box("black", [0.18, 0.66, 0.2], [0.82, 0, 0.06], 0.012);
    for (let i = 0; i < 7; i++) {
      k.box("black", [0.2, 0.012, 0.22], [0.825, -0.28 + i * 0.093, 0.065], 0);
      if (i < 6) {
        k.screw([0.82, -0.235 + i * 0.093, 0.165], "z", 0.026, "brass");
        k.tube((["wireRed", "wireBlack", "wireRed", "wireBlack", "wireBlue", "wireYellow"] as Finish[])[i], [[0.86, -0.235 + i * 0.093, 0.15], [1.0, -0.235 + i * 0.093, 0.13], [1.08, -0.1 + i * 0.05, 0.02], [1.08, 0.5, 0]], 0.018, 24);
      }
    }
    for (const x of both) for (const y of both) k.screw([x * 0.64, y * 0.31, 0.222], "z", 0.024);
  },

  harness(k) {
    // Loom up the rear corner and across behind the filament buffer.
    (["wireRed", "wireBlack", "wireYellow", "wireBlue", "wireWhite"] as Finish[]).forEach((f, i) => {
      const o = (i - 2) * 0.034;
      k.tube(f, [[o, -1.9, 0], [o, -0.5, 0], [o, 1.1, -0.3], [0.12, 1.66 + o, -0.52], [0.6, 1.76 + o, -0.55], [2.1, 1.92 + o * 0.5, -0.55]], 0.0165, 60);
    });
    for (let i = 0; i < 3; i++) k.box("white", [0.2, 0.03, 0.06], [0, -1.6 + i * 0.35, 0], 0.008);
    k.box("satin", [0.26, 0.24, 0.16], [2.12, 1.92, -0.5], 0.03);
    // Drag chain: loops round to the toolhead beside the guide tubes. Links are
    // laid out one after another so the chain can follow the carriage.
    const chain = new THREE.CatmullRomCurve3(
      ([[2.2, 1.92, -0.44], [2.85, 1.95, -0.3], [3.3, 1.96, 0.35], [3.12, 1.98, 1.1], [2.5, 2.0, 1.42], [2.02, 1.96, 1.44]] as Vec3[]).map((p) => new THREE.Vector3(...p)),
    );
    const n = 34,
      links: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const y = chain.getTangentAt((i + 0.5) / n),
        x = new THREE.Vector3(0, 1, 0).addScaledVector(y, -y.y).normalize(),
        m = new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).setPosition(chain.getPointAt((i + 0.5) / n));
      const add = (w: number, h: number, d: number, a: number, b: number, c: number) =>
        links.push(new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(a, b, c).applyMatrix4(m));
      for (const s of both) add(0.024, 0.082, 0.15, s * 0.07, 0, 0);
      for (const s of both) add(0.12, 0.05, 0.016, 0, 0, s * 0.062);
      add(0.166, 0.03, 0.04, 0, 0.036, 0);
    }
    const inner = new Kit("chain");
    inner.add("satin", new THREE.BoxGeometry(0.01, 0.01, 0.01));
    const mesh = inner.build().children[0] as THREE.Mesh;
    mesh.geometry.dispose();
    const g = mergeGeometries(links)!;
    (g.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    mesh.geometry = g;
    mesh.name = "flexible-feed-tube";
    mesh.userData.restPositions = Float32Array.from(g.attributes.position.array);
    mesh.userData.ring = g.attributes.position.count / n;
    mesh.userData.rings = n;
    mesh.frustumCulled = false;
    k.group.add(mesh);
  },

  "chamber-heater"(k) {
    // Finned PTC core in a high-temperature frame, blown by a rear fan.
    const s = rect(0.86, 1.24, 0.05);
    s.holes.push(slot(0.68, 1.06, 0, 0, 0.03));
    k.plate("satin", s, 0.34, [0, 0, 0], "x", 0.014);
    for (let i = 0; i < 6; i++) k.box("anodized", [0.16, 0.035, 0.68], [0.05, -0.48 + i * 0.192, 0], 0);
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 26; i++) k.box("brushed", [0.13, 0.155, 0.006], [0.05, -0.384 + row * 0.192, -0.325 + i * 0.026], 0, [0.09 * (i % 2 ? 1 : -1), 0, 0]);
    k.fan([-0.11, 0.0, 0], 0.32, "x", 0.12);
    for (let i = 0; i < 7; i++) k.box("satin", [0.03, 0.02, 0.7], [0.16, -0.45 + i * 0.15, 0], 0, [0, 0, 0.5]);
    for (const z of both) k.screw([0.17, 0.57, z * 0.36], "x", 0.026);
    k.tube("wireRed", [[0, -0.6, 0.2], [-0.02, -0.75, 0.22], [-0.1, -0.95, 0.1]], 0.022, 18);
    k.tube("wireBlack", [[0, -0.6, 0.12], [-0.02, -0.78, 0.14], [-0.1, -0.98, 0.02]], 0.022, 18);
  },

  "aux-fan"(k) {
    // Tall moulded blower: closed curved face, wall-side intake, slotted outlet.
    const side: Pt[] = [[-0.13, -0.62], [0.0, -0.76], [0.13, -0.7], [0.17, -0.42], [0.17, 0.3], [0.12, 0.66], [0.02, 0.82], [-0.13, 0.86]];
    k.plate("satin", polygon(side), 1.16, [0, 0, 0], "z", 0.045);
    k.plate("black", rect(1.0, 1.1, 0.16, 0, 0.16), 0.02, [0.175, 0, 0], "x", 0.008, 14);
    k.plate("satin", rect(0.9, 1.0, 0.12, 0, 0.16), 0.03, [0.183, 0, 0], "x", 0.012, 14);
    for (let i = 0; i < 15; i++) k.box("gloss", [0.05, 0.19, 0.03], [0.158, -0.55, -0.49 + i * 0.07], 0, [0, 0.35, -0.12]);
    k.box("satin", [0.05, 0.02, 1.08], [0.18, -0.44, 0], 0.006);
    k.fan([-0.16, 0.12, 0], 0.4, "x", 0.12);
    for (const r of [0.14, 0.26, 0.38]) k.tubeRing("black", r, 0.01, [-0.225, 0.12, 0], "x");
    for (const z of both) for (const y of [-0.32, 0.6]) k.screw([0.197, y, z * 0.38], "x", 0.026);
  },

  filter(k) {
    // Drawn along x, then turned to face the rear wall.
    k.at([0, 0, 0], () => {
    const s = rect(1.46, 1.72, 0.05);
    s.holes.push(slot(1.28, 1.54, 0, 0, 0.03));
    k.plate("satin", s, 0.36, [0.02, 0, 0], "x", 0.012);
    // Ribbed cover toward the chamber.
    for (let i = 0; i < 21; i++) k.box("satin", [0.05, 1.52, 0.044], [-0.185, 0, -0.62 + i * 0.062], 0.01);
    // Pre-filter mesh, pleated particulate layer, carbon bed.
    for (let i = 0; i < 25; i++) k.box("grey", [0.008, 1.54, 0.008], [-0.15, 0, -0.62 + i * 0.0517], 0);
    for (let i = 0; i < 30; i++) k.box("grey", [0.008, 0.008, 1.28], [-0.15, -0.74 + i * 0.051, 0], 0);
    const folds = 34,
      zig: Pt[] = [];
    for (let i = 0; i <= folds; i++) zig.push([i % 2 ? 0.02 : -0.12, -0.64 + (i / folds) * 1.28]);
    const pleat = polygon([...zig, ...zig.map(([x, z]) => [x + 0.012, z] as Pt).reverse()]);
    k.add("paper", new THREE.ExtrudeGeometry(pleat, { depth: 1.52, bevelEnabled: false }).translate(0, 0, -0.76), [0, 0, 0], [-Math.PI / 2, 0, 0]);
    for (const y of [-0.38, 0, 0.38]) k.box("ceramic", [0.02, 0.012, 1.28], [-0.125, y, 0], 0);
    k.box("carbon", [0.12, 1.52, 1.27], [0.11, 0, 0], 0.01);
    for (const y of both) k.box("clip", [0.09, 0.05, 0.34], [-0.13, y * 0.83, 0], 0.012);
    }, [0, Math.PI / 2, 0]);
  },

  exhaust(k) {
    // Drawn along x, then turned to face the rear wall.
    k.at([0, 0, 0], () => {
    k.fan([0, 0, 0], 0.48, "x", 0.18);
    const s = rect(1.24, 1.3, 0.06);
    s.holes.push(slot(1.08, 1.14, 0, 0, 0.04));
    k.plate("powder", s, 0.12, [0.17, 0, 0], "x", 0.014);
    for (let i = 0; i < 7; i++) k.box("satin", [0.26, 0.016, 1.08], [0.19, -0.48 + i * 0.16, 0], 0.004, [0, 0, -0.75]);
    k.cyl("steel", 0.014, 1.14, [0.12, 0, 0.5], "y");
    }, [0, Math.PI / 2, 0]);
  },

  camera: (k) => camera(k, true),
  "nozzle-camera": (k) => camera(k, true),
  "toolhead-camera": (k) => camera(k, false),

  "temperature-sensors"(k) {
    for (const x of both) {
      k.cyl("brass", 0.026, 0.1, [x * 0.25, -0.01, 0]);
      k.lathe("ceramic", [[0, -0.095], [0.014, -0.09], [0.021, -0.07], [0.018, -0.05]], [x * 0.25, 0, 0], "y", 16, false);
      for (const s of both) k.tube(s < 0 ? "wireRed" : "wireYellow", [[x * 0.25 + s * 0.011, 0.03, 0], [x * 0.25 + 0.05 + s * 0.012, 0.2, 0], [x * 0.25 + 0.07 + s * 0.013, 0.35, -0.08]], 0.0085, 20);
      k.cyl("clip", 0.024, 0.06, [x * 0.25 + 0.012, 0.075, 0]);
    }
  },

  wiper(k) {
    // Housing with a purge plate, silicone nozzle posts and a wiping strip.
    k.box("satin", [0.56, 0.18, 0.46], [0, -0.06, 0], 0.04);
    k.box("gloss", [0.36, 0.03, 0.18], [-0.05, 0.03, 0.12], 0.008);
    k.box("orange", [0.16, 0.07, 0.12], [0.18, 0.045, 0.14], 0.02);
    k.box("satin", [0.17, 0.02, 0.03], [0.18, 0.085, 0.14], 0.004);
    for (const [x, w] of [[-0.08, 0.028], [0.06, 0.05]] as Pt[]) {
      k.cyl("orange", w, 0.13, [x, 0.08, -0.12], "y", w * 0.7);
      k.cyl("orange", w * 1.35, 0.035, [x, 0.15, -0.12]);
    }
    k.box("brushed", [0.32, 0.012, 0.05], [-0.05, 0.05, 0.0], 0);
    for (const x of both) k.screw([x * 0.235, 0.032, -0.17], "y", 0.022);
  },

  chute(k) {
    k.box("powder", [0.74, 0.66, 0.03], [0, 0, -0.32], 0.008);
    for (const x of both) k.plate("powder", polygon([[-0.33, -0.33], [0.33, -0.33], [0.33, 0.05], [0.1, 0.33], [-0.33, 0.33]]), 0.03, [x * 0.365, 0, 0], "x");
    k.box("brushed", [0.7, 0.02, 0.76], [0, -0.17, 0], 0.004, [-0.42, 0, 0]);
    for (const x of both) k.screw([x * 0.28, 0.24, -0.3], "z", 0.026);
  },

  cutter(k) {
    for (const x of both)
      k.at([x * 0.715, 0, 0], () => {
        // Cast lever flaring outward at the top; squeezing it drives the blade.
        const lever = polygon((([[0, -0.36], [0.05, -0.36], [0.075, 0.0], [0.17, 0.5], [0.16, 0.64], [0.1, 0.66], [0.07, 0.5], [0.0, 0.1]] as Pt[]).map(([a, b]) => [a * x, b] as Pt)));
        k.plate("shell", lever, 0.26, [0, 0, 0], "z", 0.014);
        k.cyl("steel", 0.03, 0.28, [x * 0.03, -0.29, 0], "z");
        k.plate("steel", polygon([[-0.03, 0], [0.03, 0], [0.03, -0.11], [-0.03, -0.075]].map(([a, b]) => [a * x, b] as Pt)), 0.012, [-x * 0.02, -0.34, 0.05], "z", 0.002);
        for (let i = 0; i < 6; i++) k.tubeRing("steel", 0.03, 0.006, [-x * (0.005 + i * 0.012), -0.12, 0.02], "x");
      });
  },
};

function sidePanel(k: Kit, side: 1 | -1) {
  // Painted one-piece shell: flat side, large rounded corners, short returns.
  const r = 0.36,
    out = side * 0.03,
    edge = 2.57,
    back = side * -0.39;
  for (const z of both) {
    const path: Pt[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = (i / 14) * (Math.PI / 2);
      path.push([out - side * (r - Math.sin(t) * r), z * (edge - r + Math.cos(t) * r)]);
    }
    path.unshift([back, z * edge]);
    k.wall("shell", side * z > 0 ? path : path.reverse(), -2.96, 3.1, 0.05);
  }
  const flat = rect(4.42, 6.06, 0.001, 0, 0.07);
  flat.holes.push(slot(3.74, 2.5, 0, 1.2, 0.2));
  k.plate("shell", flat, 0.05, [side * 0.005, 0, 0], "x", 0, 14);
  // Tinted window set just below the surface, with its printed border.
  k.plate("tint", rect(3.73, 2.49, 0.195, 0, 1.2), 0.03, [side * 0.002, 0, 0], "x", 0.006, 14);
  const border = rect(3.73, 2.49, 0.195, 0, 1.2);
  border.holes.push(slot(3.5, 2.26, 0, 1.2, 0.12));
  k.plate("gloss", border, 0.008, [side * -0.018, 0, 0], "x", 0, 14);
}

function hotend(k: Kit) {
  // Nozzle: hardened tip, hex, threaded shank, thin heat break.
  k.lathe("steel", [[0.011, -0.365], [0.02, -0.365], [0.068, -0.3], [0.072, -0.292]], [0, 0, 0], "y", 28);
  k.lathe("gloss", [[0.0, -0.355], [0.011, -0.364]], [0, 0, 0], "y", 16);
  k.cyl("brass", 0.082, 0.045, [0, -0.268, 0], "y", 0.082, 6);
  k.cyl("copper", 0.06, 0.2, [0, -0.17, 0]);
  // Silicone sock, tapered toward the nozzle.
  k.plate("sock", polygon([[-0.15, 0.0], [-0.16, -0.02], [-0.16, -0.15], [-0.1, -0.2], [-0.085, -0.265], [0.085, -0.265], [0.1, -0.2], [0.16, -0.15], [0.16, -0.02], [0.15, 0.0]]), 0.26, [0, 0, 0], "z", 0.022);
  for (let i = -1; i <= 1; i++) k.tube("orange", [[i * 0.028, -0.085, 0.133], [i * 0.028 + 0.009, -0.07, 0.133], [i * 0.028 - 0.009, -0.05, 0.133], [i * 0.028, -0.035, 0.133]], 0.0048, 10, 5);
  k.decal(["CAUTION HOT"], [0, -0.122, 0.1315], 0.2, { color: "#e89a3c", ratio: 6 });
  k.cyl("steel", 0.03, 0.12, [0, -0.0, 0]);
  // Black finned cold side with a size label.
  k.cyl("blackAnodized", 0.062, 0.34, [0, 0.17, 0]);
  k.box("satin", [0.26, 0.065, 0.24], [0, 0.05, 0], 0.012);
  k.box("label", [0.2, 0.036, 0.004], [0, 0.05, 0.121], 0);
  k.decal(["0.4 mm"], [0, 0.05, 0.1235], 0.15, { ratio: 4.2, color: "#15181a" });
  for (let i = 0; i < 6; i++) k.plate("blackAnodized", rect(0.27, 0.24, 0.03), 0.014, [0, 0.105 + i * 0.037, 0], "y", 0.002, 4);
  k.box("satin", [0.2, 0.05, 0.2], [0, 0.335, 0], 0.012);
  k.cyl("steel", 0.045, 0.03, [0, 0.37, 0]);
}

function spool(k: Kit, f: Finish) {
  const flange = new THREE.Shape();
  flange.absarc(0, 0, 0.7, 0, TAU, false);
  flange.holes.push(hole(0.17));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU,
      p = new THREE.Path(),
      w = 0.36;
    p.absarc(0, 0, 0.6, a + w, a - w, true);
    p.absarc(0, 0, 0.27, a - w * 0.8, a + w * 0.8, false);
    p.closePath();
    flange.holes.push(p);
  }
  for (const s of both) k.plate("grey", flange, 0.035, [s * 0.34, 0, 0], "x", 0.008, 14);
  k.cyl("grey", 0.2, 0.68, [0, 0, 0], "x");
  // Individual windings read as ridges.
  const wound: Pt[] = [[0.2, -0.315]],
    turns = 26;
  for (let i = 0; i < turns; i++) {
    const y = -0.315 + (i / turns) * 0.63,
      d = 0.63 / turns;
    wound.push([0.545, y + d * 0.08], [0.557, y + d * 0.35], [0.557, y + d * 0.65], [0.545, y + d * 0.92]);
  }
  wound.push([0.2, 0.315]);
  k.lathe(f, wound, [0, 0, 0], "x", 48);
}

function connector(k: Kit, x: number, y: number, w: number, n: number, f: Finish) {
  k.box(f, [w, 0.065, 0.075], [x, y, 0.05], 0.006);
  k.box("gloss", [w * 0.86, 0.036, 0.004], [x, y, 0.0885], 0);
  for (let i = 0; i < n; i++) k.box("gold", [0.009, 0.009, 0.012], [x - w * 0.36 + (i / Math.max(1, n - 1)) * w * 0.72, y, 0.09], 0);
}
function pins(k: Kit, x: number, y: number, size: number, n: number) {
  for (let i = 0; i < n; i++) {
    const o = (i / (n - 1) - 0.5) * size * 0.84;
    for (const s of both) {
      k.box("steel", [0.02, size * 0.035, 0.006], [x + s * (size / 2 + 0.008), y + o, 0.02], 0);
      k.box("steel", [size * 0.035, 0.02, 0.006], [x + o, y + s * (size / 2 + 0.008), 0.02], 0);
    }
  }
}
function passives(k: Kit, w: number, h: number, n: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * w,
      y = (r() - 0.5) * h,
      turn = r() > 0.5;
    k.box(r() > 0.5 ? "ceramic" : "chip", turn ? [0.026, 0.013, 0.012] : [0.013, 0.026, 0.012], [x, y, 0.022], 0);
    for (const s of both) k.box("steel", turn ? [0.006, 0.014, 0.013] : [0.014, 0.006, 0.013], [x + (turn ? s * 0.014 : 0), y + (turn ? 0 : s * 0.014), 0.022], 0);
  }
}
function mainboard(k: Kit) {
  k.box("anodized", [1.45, 1.9, 0.02], [0, 0, -0.09], 0);
  for (const x of both)
    for (const y of both) {
      k.cyl("brass", 0.032, 0.07, [x * 0.6, y * 0.82, -0.05], "z", 0.032, 6);
      k.screw([x * 0.6, y * 0.82, 0.025], "z", 0.032, "steel");
    }
  k.add("pcb", new THREE.BoxGeometry(1.35, 1.8, 0.032));
  // Processor under a finned heatsink, memory beside it.
  k.box("chip", [0.36, 0.36, 0.035], [-0.12, 0.25, 0.03], 0.004);
  k.box("blackAnodized", [0.38, 0.38, 0.03], [-0.12, 0.25, 0.065], 0.004);
  for (let i = 0; i < 11; i++) k.box("blackAnodized", [0.012, 0.38, 0.12], [-0.295 + i * 0.035, 0.25, 0.135], 0);
  for (const y of both) k.box("chip", [0.2, 0.13, 0.026], [0.24, 0.25 + y * 0.1, 0.028], 0.004);
  k.box("chip", [0.15, 0.18, 0.026], [0.46, 0.27, 0.028], 0.004);
  k.box("brushed", [0.26, 0.2, 0.045], [-0.48, 0.55, 0.036], 0.01);
  k.box("chip", [0.17, 0.17, 0.028], [-0.1, -0.22, 0.03], 0.004);
  pins(k, -0.1, -0.22, 0.17, 12);
  // Motor-driver bank with heat spreaders.
  for (let i = 0; i < 4; i++) {
    const x = -0.45 + i * 0.3;
    k.box("chip", [0.13, 0.13, 0.024], [x, -0.52, 0.027], 0.004);
    pins(k, x, -0.52, 0.13, 7);
    k.box("cast", [0.09, 0.09, 0.03], [x, -0.52, 0.052], 0);
  }
  // Bulk capacitors, inductors, fuse.
  for (let i = 0; i < 4; i++) {
    k.cyl("satin", 0.062, 0.17, [0.26 + (i % 2) * 0.16, -0.14 - Math.floor(i / 2) * 0.16, 0.1], "z");
    k.cyl("brushed", 0.052, 0.004, [0.26 + (i % 2) * 0.16, -0.14 - Math.floor(i / 2) * 0.16, 0.187], "z");
  }
  for (let i = 0; i < 3; i++) {
    k.box("grey", [0.12, 0.12, 0.07], [-0.5, 0.2 - i * 0.17, 0.05], 0.018);
    k.cyl("copper", 0.03, 0.005, [-0.5, 0.2 - i * 0.17, 0.087], "z");
  }
  k.box("wireYellow", [0.16, 0.05, 0.06], [0.42, 0.52, 0.045], 0.01);
  // Edge connectors, USB shells and a coin cell.
  for (let i = 0; i < 6; i++) connector(k, -0.52 + i * 0.208, -0.82, 0.15, 4, i % 3 === 1 ? "black" : "white");
  for (let i = 0; i < 4; i++) connector(k, -0.3 + i * 0.2, 0.83, 0.14, 4, i % 2 ? "white" : "black");
  for (let i = 0; i < 2; i++) k.box("steel", [0.13, 0.16, 0.08], [0.58, 0.02 - i * 0.24, 0.055], 0.008);
  k.cyl("steel", 0.1, 0.03, [0.1, 0.62, 0.035], "z");
  k.box("ledGreen", [0.024, 0.014, 0.01], [-0.58, -0.66, 0.02], 0);
  passives(k, 1.2, 1.5, 150, 11);
}

function camera(k: Kit, light: boolean) {
  k.box("satin", [0.26, 0.21, 0.14], [0, 0, 0], 0.03);
  k.lathe("blackAnodized", [[0.088, 0.06], [0.088, 0.115], [0.078, 0.13], [0.062, 0.13], [0.05, 0.105]], [0, 0, 0], "z", 32);
  k.lathe("lens", [[0.055, 0.105], [0.046, 0.121], [0.03, 0.13], [0, 0.134]], [0, 0, 0], "z", 32, false);
  k.tubeRing("anodized", 0.088, 0.006, [0, 0, 0.09], "z");
  if (light) for (const x of both) k.box("led", [0.03, 0.03, 0.008], [x * 0.106, -0.075, 0.072], 0);
  for (const x of both) k.screw([x * 0.105, 0.078, 0.07], "z", 0.014);
  k.box("kapton", [0.09, 0.1, 0.006], [0, 0.03, -0.075], 0);
  k.tube("kapton", [[0, 0.06, -0.075], [0, 0.17, -0.1], [0, 0.26, -0.17]], 0.013, 14);
}

/** Loft from a rectangular inlet to a thin outlet slit. */
function duct(from: Vec3, to: Vec3, w1: number, d1: number, w2: number, d2: number, bow: number) {
  const rows = 14,
    cols = 24,
    v: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows,
      e = t * t * (3 - 2 * t);
    const cx = from[0] + (to[0] - from[0]) * e + Math.sin(t * Math.PI) * bow,
      cy = from[1] + (to[1] - from[1]) * t,
      cz = from[2] + (to[2] - from[2]) * e;
    const w = (w1 + (w2 - w1) * e) / 2,
      d = (d1 + (d2 - d1) * e) / 2;
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols) * TAU,
        x = Math.cos(a),
        z = Math.sin(a),
        // Superellipse keeps corners soft but clearly rectangular.
        q = Math.pow(Math.abs(x) ** 5 + Math.abs(z) ** 5, -0.2);
      v.push(cx + x * q * w, cy, cz + z * q * d);
      if (i < rows && c < cols) {
        const k = i * (cols + 1) + c;
        index.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function buildPart(id: string): THREE.Group {
  const kit = new Kit(id);
  builders[id]?.(kit);
  const g = kit.build();
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    // Remember the finish so highlighting and ghosting can be undone exactly.
    o.userData.baseColor = m.color.clone();
    o.userData.baseOpacity = m.opacity;
    o.userData.baseTransparent = m.transparent;
    o.userData.baseMetalness = m.metalness;
    o.userData.baseEmissive = m.emissive.clone();
    o.userData.baseEmissiveIntensity = m.emissiveIntensity;
  });
  return g;
}

export function createPrinter() {
  const root = new THREE.Group();
  root.name = "H2D educational reconstruction";
  root.scale.setScalar(0.1);
  root.userData = {
    units: "meters",
    notice: "Independent approximate reconstruction; not factory CAD.",
  };
  parts.forEach((part) => {
    const g = buildPart(part.id);
    g.position.set(...part.position);
    g.userData = {
      componentId: part.id,
      accuracy: part.accuracy,
      sourceIds: part.sources,
    };
    g.traverse((o) => {
      // Viewer-only bookkeeping does not belong in the exported file.
      if (o instanceof THREE.Mesh) o.userData = {};
    });
    root.add(g);
  });
  return root;
}
