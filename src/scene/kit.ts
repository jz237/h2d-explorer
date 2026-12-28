import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Vec3 } from "../data/components";
import { finish, fitted, tileOf, textTexture, uniform, type Finish } from "./materials";

export type Axis = "x" | "y" | "z";
export type Pt = [number, number];
const TAU = Math.PI * 2;

/** Project UVs along the dominant normal so grain has one scale everywhere. */
function projectUV(g: THREE.BufferGeometry, tile: number) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    const [u, v] =
      ax > ay && ax > az
        ? [p.getZ(i), p.getY(i)]
        : ay > az
          ? [p.getX(i), p.getZ(i)]
          : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * tile;
    uv[i * 2 + 1] = v * tile;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

export function polygon(points: Pt[]) {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
}
export function roundRect<T extends THREE.Path>(
  s: T,
  w: number,
  h: number,
  r: number,
  cx = 0,
  cy = 0,
): T {
  const x = cx - w / 2,
    y = cy - h / 2;
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export const rect = (w: number, h: number, r = 0.05, cx = 0, cy = 0) =>
  roundRect(new THREE.Shape(), w, h, r, cx, cy);
export const slot = (w: number, h: number, cx = 0, cy = 0, r = 9) =>
  roundRect(new THREE.Path(), w, h, r, cx, cy);
export const hole = (r: number, cx = 0, cy = 0) => {
  const p = new THREE.Path();
  p.absarc(cx, cy, r, 0, TAU, true);
  return p;
};
export function gearShape(teeth: number, outer: number, depth: number, bore: number) {
  const pts: Pt[] = [];
  for (let i = 0; i < teeth; i++)
    for (const [f, r] of [
      [0.0, outer - depth],
      [0.22, outer - depth],
      [0.38, outer],
      [0.62, outer],
      [0.8, outer - depth],
    ] as Pt[]) {
      const a = ((i + f) / teeth) * TAU;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  const s = polygon(pts);
  if (bore) s.holes.push(hole(bore));
  return s;
}

/** Collects solids by finish and merges each finish into a single mesh. */
export class Kit {
  readonly group = new THREE.Group();
  private buckets = new Map<Finish, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  constructor(name = "") {
    this.group.name = name;
  }
  /** Run `draw` inside a translated / rotated local frame. */
  at(pos: Vec3, draw: () => void, rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    this.stack.push(this.top.clone().multiply(m));
    draw();
    this.stack.pop();
    return this;
  }
  private get top() {
    return this.stack[this.stack.length - 1];
  }
  add(f: Finish, source: THREE.BufferGeometry, pos: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]) {
    let g = source.index ? source.toNonIndexed() : source;
    if (g !== source) source.dispose();
    const keep = fitted(f) && g.attributes.uv;
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", ...(keep ? ["uv"] : [])].includes(name))
        g.deleteAttribute(name);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...pos),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    g.applyMatrix4(this.top);
    if (!keep) projectUV(g, tileOf(f));
    g = g.clone();
    g.clearGroups();
    const list = this.buckets.get(f);
    if (list) list.push(g);
    else this.buckets.set(f, [g]);
    return this;
  }
  box(f: Finish, size: Vec3, pos: Vec3 = [0, 0, 0], r?: number, rot?: Vec3) {
    const small = Math.min(...size),
      radius = r ?? Math.min(0.018, small * 0.28);
    const g =
      small < 0.03 || radius <= 0.001
        ? new THREE.BoxGeometry(...size)
        : new RoundedBoxGeometry(...size, radius > 0.04 ? 3 : 1, Math.min(radius, small * 0.49));
    return this.add(f, g, pos, rot);
  }
  cyl(f: Finish, r: number, len: number, pos: Vec3 = [0, 0, 0], axis: Axis = "y", r2 = r, seg?: number) {
    // Chamfered ends catch light the way turned parts do.
    const c = Math.min(r, r2, len) * 0.09,
      n = seg ?? (r > 0.3 ? 48 : r > 0.09 ? 28 : r > 0.03 ? 18 : 10);
    const h = len / 2;
    return this.lathe(
      f,
      [
        [0, -h],
        [r2 - c, -h],
        [r2, -h + c],
        [r, h - c],
        [r - c, h],
        [0, h],
      ],
      pos,
      axis,
      n,
      true,
    );
  }
  /** Profile is [radius, height]. `faceted` keeps hard edges between segments. */
  lathe(f: Finish, profile: Pt[], pos: Vec3 = [0, 0, 0], axis: Axis = "y", seg = 32, faceted = true) {
    const rot: Vec3 =
      axis === "x" ? [0, 0, -Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    if (!faceted)
      return this.add(f, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), pos, rot);
    const bands: THREE.BufferGeometry[] = [];
    for (let i = 1; i < profile.length; i++) {
      const g = new THREE.LatheGeometry(
        [new THREE.Vector2(...profile[i - 1]), new THREE.Vector2(...profile[i])],
        seg,
      );
      bands.push(g.toNonIndexed());
      g.dispose();
    }
    return this.add(f, mergeGeometries(bands)!, pos, rot);
  }
  /** Vertical sheet following an outer [x, z] path, thickened to its right. Smooth-shaded round the bends. */
  wall(f: Finish, path: Pt[], y0: number, y1: number, thickness: number) {
    const normals = path.map((_, i): Pt => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
    const inner = path.map(([x, z], i): Pt => [x - normals[i][0] * thickness, z - normals[i][1] * thickness]);
    const v: number[] = [],
      n: number[] = [];
    const quad = (points: Vec3[], ns: Vec3[]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        v.push(...points[i]);
        n.push(...ns[i]);
      }
    };
    const up: Vec3 = [0, 1, 0],
      down: Vec3 = [0, -1, 0];
    for (let i = 1; i < path.length; i++) {
      const [a, b, c, d] = [path[i - 1], path[i], inner[i - 1], inner[i]],
        na: Vec3 = [normals[i - 1][0], 0, normals[i - 1][1]],
        nb: Vec3 = [normals[i][0], 0, normals[i][1]],
        flip = ([x, y, z]: Vec3): Vec3 => [-x, y, -z];
      quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [na, nb, nb, na]);
      quad([[d[0], y0, d[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [d[0], y1, d[1]]], [flip(nb), flip(na), flip(na), flip(nb)]);
      quad([[a[0], y1, a[1]], [b[0], y1, b[1]], [d[0], y1, d[1]], [c[0], y1, c[1]]], [up, up, up, up]);
      quad([[c[0], y0, c[1]], [d[0], y0, d[1]], [b[0], y0, b[1]], [a[0], y0, a[1]]], [down, down, down, down]);
    }
    for (const end of [0, path.length - 1]) {
      const [a, c] = end ? [inner[end], path[end]] : [path[0], inner[0]],
        s = end ? 1 : -1,
        t: Vec3 = [normals[end][1] * s, 0, -normals[end][0] * s];
      quad([[c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]]], [t, t, t, t]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
    return this.add(f, g);
  }
  tubeRing(f: Finish, r: number, thick: number, pos: Vec3, axis: Axis = "y") {
    return this.add(
      f,
      new THREE.TorusGeometry(r, thick, 8, 36),
      pos,
      axis === "y" ? [Math.PI / 2, 0, 0] : axis === "x" ? [0, Math.PI / 2, 0] : [0, 0, 0],
    );
  }
  /** Extrude an XY profile along `axis`, centred on `pos`. */
  plate(f: Finish, shape: THREE.Shape, depth: number, pos: Vec3 = [0, 0, 0], axis: Axis = "z", bevel?: number, curveSegments = 8) {
    const b = Math.min(bevel ?? 0.008, depth * 0.45);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: depth - b * 2,
      bevelEnabled: b > 0.0005,
      bevelThickness: b,
      bevelSize: b,
      bevelOffset: -b,
      bevelSegments: b > 0.02 ? 3 : 1,
      steps: 1,
      curveSegments,
    });
    g.translate(0, 0, b - depth / 2);
    // x: profile drawn as (z, y). y: profile drawn as (x, -z).
    return this.add(f, g, pos, axis === "x" ? [0, -Math.PI / 2, 0] : axis === "y" ? [-Math.PI / 2, 0, 0] : [0, 0, 0]);
  }
  tube(f: Finish, points: Vec3[], r: number, seg = points.length * 10, radial = 8) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return this.add(f, new THREE.TubeGeometry(curve, seg, r, radial, false));
  }
  /** Socket-head cap screw, head facing along `dir`. */
  screw(pos: Vec3, dir: Axis | "-x" | "-y" | "-z" = "z", r = 0.034, f: Finish = "blackAnodized") {
    const rot: Vec3 = {
      x: [0, 0, -Math.PI / 2],
      "-x": [0, 0, Math.PI / 2],
      y: [0, 0, 0],
      "-y": [Math.PI, 0, 0],
      z: [Math.PI / 2, 0, 0],
      "-z": [-Math.PI / 2, 0, 0],
    }[dir] as Vec3;
    return this.at(
      pos,
      () => {
        this.lathe(f, [[r, -0.012], [r, 0.014], [r * 0.86, 0.022], [r * 0.56, 0.022], [r * 0.52, 0.006], [0, 0.006]], [0, 0, 0], "y", 14);
        this.cyl("gloss", r * 0.5, 0.004, [0, 0.0065, 0], "y", r * 0.5, 6);
      },
      rot,
    );
  }
  /** Helical thread as displaced surface: real geometry, one mesh. */
  thread(f: Finish, r: number, len: number, pitch: number, pos: Vec3, depth = r * 0.17) {
    const rows = Math.ceil((len / pitch) * 7),
      cols = 14,
      vertices: number[] = [],
      index: number[] = [];
    for (let y = 0; y <= rows; y++)
      for (let c = 0; c <= cols; c++) {
        const a = (c / cols) * TAU,
          h = (y / rows) * len;
        const phase = (((h / pitch + c / cols) % 1) + 1) % 1,
          wave = Math.min(1, Math.max(0, Math.abs(phase - 0.5) * 3.4 - 0.35)),
          rr = r - depth * wave;
        vertices.push(Math.cos(a) * rr, h - len / 2, Math.sin(a) * rr);
        if (y < rows && c < cols) {
          const i = y * (cols + 1) + c;
          index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return this.add(f, g, pos);
  }
  /** Toothed belt around a closed XZ path. */
  belt(path: Pt[], y: number, width = 0.085, thickness = 0.018, pitch = 0.045) {
    const curve = new THREE.CurvePath<THREE.Vector2>();
    path.forEach((p, i) =>
      curve.add(new THREE.LineCurve(new THREE.Vector2(...p), new THREE.Vector2(...path[(i + 1) % path.length]))),
    );
    path.forEach((p, i) => {
      const q = path[(i + 1) % path.length],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        a = Math.atan2(q[1] - p[1], q[0] - p[0]);
      this.at([(p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2], () => {
        this.add("rubber", new THREE.BoxGeometry(l + thickness * 0.6, width, thickness));
        const n = Math.floor(l / pitch);
        if (l > 0.3)
          for (let t = 0; t < n; t++)
            this.add("rubber", new THREE.BoxGeometry(pitch * 0.48, width * 0.94, 0.014), [-l / 2 + (t + 0.5) * (l / n), 0, -thickness / 2 - 0.006]);
      }, [0, -a, 0]);
    });
    return this;
  }
  pulley(pos: Vec3, r = 0.13, h = 0.1, axis: Axis = "y", toothed = true) {
    const rot: Vec3 = axis === "z" ? [Math.PI / 2, 0, 0] : axis === "x" ? [0, 0, Math.PI / 2] : [0, 0, 0];
    return this.at(pos, () => {
      this.plate("anodized", toothed ? gearShape(22, r, r * 0.09, 0.03) : new THREE.Shape().absarc(0, 0, r, 0, TAU, false) as THREE.Shape, h, [0, 0, 0], "y", 0.002);
      for (const s of [-1, 1]) this.cyl("anodized", r * 1.24, 0.014, [0, s * (h / 2 + 0.007), 0]);
      this.cyl("steel", r * 0.42, h + 0.05, [0, 0, 0]);
      this.cyl("blackAnodized", r * 0.26, h + 0.09, [0, 0, 0], "y", r * 0.26, 6);
    }, rot);
  }
  /** Axial fan: moulded frame, swept blades, struts and hub. Rotor spins. */
  fan(pos: Vec3, r: number, axis: Axis = "z", depth = 0.13, text = "24V") {
    const rot: Vec3 = axis === "x" ? [0, Math.PI / 2, 0] : axis === "y" ? [-Math.PI / 2, 0, 0] : [0, 0, 0];
    this.at(pos, () => {
      const s = rect(r * 2.3, r * 2.3, r * 0.22);
      s.holes.push(hole(r));
      for (const x of [-1, 1]) for (const y of [-1, 1]) s.holes.push(hole(r * 0.1, x * r * 0.96, y * r * 0.96));
      this.plate("black", s, depth, [0, 0, 0], "z", 0.008, 20);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.5;
        this.box("black", [r * 0.75, r * 0.1, depth * 0.2], [Math.cos(a) * r * 0.65, Math.sin(a) * r * 0.65, -depth * 0.38], 0, [0, 0, a]);
      }
      this.cyl("black", r * 0.4, depth * 0.22, [0, 0, -depth * 0.38], "z");
      const rotor = new Kit("fan-rotor");
      for (let i = 0; i < 9; i++) rotor.add("satin", blade(r * 0.34, r * 0.94, depth * 0.62), [0, 0, 0], [0, 0, (i / 9) * TAU]);
      rotor.lathe("satin", [[r * 0.37, -depth * 0.3], [r * 0.37, depth * 0.28], [r * 0.3, depth * 0.36], [0, depth * 0.36]], [0, 0, 0], "z", 28);
      rotor.cyl("label", r * 0.27, 0.004, [0, 0, depth * 0.365], "z");
      rotor.decal([text], [0, 0, depth * 0.375], r * 0.42, { color: "#3a3f42" });
      this.nest(rotor);
    }, rot);
    return this;
  }
  /** Attach an independently moving child kit in the current frame. */
  nest(kit: Kit) {
    const g = kit.build();
    this.top.decompose(g.position, g.quaternion, g.scale);
    this.group.add(g);
    return this;
  }
  decal(lines: string[], pos: Vec3, w: number, opts: { color?: string; background?: string; weight?: number; ratio?: number; rot?: Vec3 } = {}) {
    const { rot = [0, 0, 0], ...text } = opts;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w / (text.ratio ?? 4)),
      uniform(new THREE.MeshStandardMaterial({
        map: textTexture(lines, text),
        transparent: true,
        depthWrite: false,
        roughness: 0.5,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })),
    );
    m.name = "decal";
    m.applyMatrix4(
      this.top.clone().multiply(
        new THREE.Matrix4().compose(
          new THREE.Vector3(...pos),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
          new THREE.Vector3(1, 1, 1),
        ),
      ),
    );
    this.group.add(m);
    return this;
  }
  build() {
    for (const [f, list] of this.buckets) {
      const geometry = mergeGeometries(list)!;
      list.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(geometry, finish(f));
      mesh.name = `${this.group.name}-${f}`;
      const clear = mesh.material.transparent;
      mesh.castShadow = !clear;
      mesh.receiveShadow = !clear;
      if (clear) mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    this.buckets.clear();
    return this.group;
  }
}

function blade(inner: number, outer: number, depth: number) {
  const rows = 8,
    cols = 4,
    vertices: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows,
      r = inner + (outer - inner) * t,
      sweep = t * t * 0.42,
      chord = 0.44 + 0.12 * Math.sin(t * Math.PI);
    for (let j = 0; j <= cols; j++) {
      const u = j / cols - 0.5,
        a = sweep + u * chord * 1.15;
      vertices.push(Math.cos(a) * r, Math.sin(a) * r, (u * (1.05 - t * 0.45) + (0.25 - u * u) * 0.5) * depth);
      if (i < rows && j < cols) {
        const k = i * (cols + 1) + j;
        index.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
        index.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
