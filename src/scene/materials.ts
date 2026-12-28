import * as THREE from "three";

// Procedural finishes. Every texture is drawn here at load time: no image files,
// no third-party assets. Textures are shared; materials are created per part so
// highlighting one assembly never affects another.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export { rng };
const cache = new Map<string, THREE.Texture>();
function shared<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key) as T | undefined;
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}
function sheet(
  size: number,
  height = size,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")!];
}
/** Tileable value noise, octave-summed, in 0…1. */
function field(size: number, seed: number, cells: [number, number][]) {
  const out = new Float32Array(size * size);
  let total = 0;
  cells.forEach(([cx, cy], octave) => {
    const r = rng(seed + octave * 101),
      grid = Float32Array.from({ length: cx * cy }, r),
      weight = 1 / (octave + 1);
    total += weight;
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cy,
        y0 = Math.floor(fy),
        ty = fy - y0,
        sy = ty * ty * (3 - 2 * ty),
        r0 = (y0 % cy) * cx,
        r1 = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cx,
          x0 = Math.floor(fx),
          tx = fx - x0,
          sx = tx * tx * (3 - 2 * tx),
          a = x0 % cx,
          b = (x0 + 1) % cx;
        const top = grid[r0 + a] + (grid[r0 + b] - grid[r0 + a]) * sx,
          bottom = grid[r1 + a] + (grid[r1 + b] - grid[r1 + a]) * sx;
        out[y * size + x] += (top + (bottom - top) * sy) * weight;
      }
    }
  });
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
function tiling(canvas: HTMLCanvasElement, srgb = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function normalFrom(h: Float32Array, size: number, strength: number) {
  const [canvas, c] = sheet(size),
    image = c.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (dx: number, dy: number) =>
        h[((y + dy + size) % size) * size + ((x + dx + size) % size)];
      const nx = (at(-1, 0) - at(1, 0)) * strength,
        ny = (at(0, 1) - at(0, -1)) * strength,
        l = 1 / Math.hypot(nx, ny, 1),
        i = (y * size + x) * 4;
      image.data[i] = (nx * l * 0.5 + 0.5) * 255;
      image.data[i + 1] = (ny * l * 0.5 + 0.5) * 255;
      image.data[i + 2] = (l * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return tiling(canvas);
}
function greyFrom(h: Float32Array, size: number, low: number, high: number) {
  const [canvas, c] = sheet(size),
    image = c.createImageData(size, size);
  for (let i = 0; i < h.length; i++) {
    const v = (low + (high - low) * h[i]) * 255;
    image.data.set([v, v, v, 255], i * 4);
  }
  c.putImageData(image, 0, 0);
  return tiling(canvas);
}
const grain = () =>
  shared("grain", () =>
    normalFrom(field(256, 7, [[96, 96], [128, 128], [40, 40]]), 256, 1.7),
  );
const brushedNormal = () =>
  shared("brushed-n", () =>
    normalFrom(field(256, 21, [[4, 128], [9, 85], [3, 250]]), 256, 0.8),
  );
const brushedRough = () =>
  shared("brushed-r", () =>
    greyFrom(field(256, 21, [[4, 128], [9, 85], [3, 250]]), 256, 0.62, 1),
  );
const peiHeight = () => field(512, 33, [[170, 170], [90, 90], [230, 230]]);
const peiNormal = () =>
  shared("pei-n", () => normalFrom(peiHeight(), 512, 4.6));
const peiColor = () =>
  shared("pei-c", () => {
    const t = greyFrom(peiHeight(), 512, 0.66, 1.12);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
const smudge = () =>
  shared("smudge", () =>
    greyFrom(field(256, 51, [[5, 5], [11, 11], [23, 23]]), 256, 0.55, 1.25),
  );
const granules = () =>
  shared("granules", () =>
    normalFrom(field(256, 71, [[36, 36], [52, 52]]), 256, 6),
  );
const perforation = () =>
  shared("perforation", () => {
    const [canvas, c] = sheet(128, 128);
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#07090a";
    for (const [x, y] of [
      [32, 32],
      [96, 32],
      [0, 96],
      [64, 96],
      [128, 96],
    ]) {
      c.beginPath();
      c.arc(x, y, 21, 0, 7);
      c.fill();
    }
    return tiling(canvas, true);
  });

/** 1 when the enclosure is closed round the build chamber, 0 when it is not. */
export const chamber = { value: 1 };
/**
 * Reflections come from one studio map, which knows nothing about walls. Hold
 * them back inside the chamber, more so toward the rear, so it reads as an
 * enclosed space lit by its own strip.
 */
function shadeChamber(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.chamber = chamber;
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vRoom;")
    .replace("#include <project_vertex>", "#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vRoom;\nuniform float chamber;")
    .replace(
      "#include <aomap_fragment>",
      `#include <aomap_fragment>
      vec3 q = abs(vRoom - vec3(0.0, 3.25, 0.0));
      float room = (1.0 - smoothstep(2.32, 2.42, q.x)) * (1.0 - smoothstep(2.75, 2.93, q.y)) * (1.0 - smoothstep(2.38, 2.5, q.z));
      float open = mix(0.34, 0.8, smoothstep(-2.4, 2.4, vRoom.z)) * mix(0.72, 1.0, smoothstep(0.5, 4.5, vRoom.y));
      float hold = mix(1.0, open, room * chamber);
      reflectedLight.indirectDiffuse *= hold;
      reflectedLight.indirectSpecular *= hold;
      reflectedLight.directDiffuse *= mix(1.0, hold, 0.5);`,
    );
}

/** One-pixel stand-ins. See `uniform()` below. */
const blank = (color: string) =>
  shared("blank" + color, () => {
    const [canvas, c] = sheet(1);
    c.fillStyle = color;
    c.fillRect(0, 0, 1, 1);
    return new THREE.CanvasTexture(canvas);
  });
/**
 * Fill every texture slot so all finishes share one shader program. Linking a
 * program per combination of maps is what makes a detailed model slow to open.
 */
export function uniform<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.map ??= blank("#ffffff");
  m.emissiveMap ??= blank("#ffffff");
  m.roughnessMap ??= blank("#ffffff");
  if (!m.normalMap) {
    m.normalMap = blank("#8080ff");
    m.normalScale.setScalar(0);
  }
  if (!m.onBeforeCompile.name) {
    m.onBeforeCompile = shadeChamber;
    m.customProgramCacheKey = () => "h2d-solid";
  }
  return m;
}

/** Solder mask, traces, vias and silkscreen. Decorative, not a real layout. */
function pcbTexture(seed: number) {
  return shared("pcb" + seed, () => {
    const [canvas, c] = sheet(1024),
      r = rng(seed);
    c.fillStyle = "#0b3a2e";
    c.fillRect(0, 0, 1024, 1024);
    c.lineCap = "round";
    for (let bus = 0; bus < 46; bus++) {
      let x = r() * 1024,
        y = r() * 1024,
        dir = Math.floor(r() * 4) * 2;
      const lines = 2 + Math.floor(r() * 6),
        points: [number, number][] = [[x, y]];
      for (let i = 0; i < 4; i++) {
        const len = 50 + r() * 190,
          a = (dir * Math.PI) / 4;
        x += Math.cos(a) * len;
        y += Math.sin(a) * len;
        points.push([x, y]);
        dir += r() > 0.5 ? 1 : -1;
      }
      c.strokeStyle = r() > 0.4 ? "#175a46" : "#1d6a52";
      c.lineWidth = 2.6;
      for (let i = 0; i < lines; i++) {
        c.beginPath();
        points.forEach(([px, py], n) =>
          c[n ? "lineTo" : "moveTo"](px + i * 7, py + i * 7),
        );
        c.stroke();
        for (const [px, py] of [points[0], points[points.length - 1]]) {
          c.fillStyle = "#c8a45c";
          c.beginPath();
          c.arc(px + i * 7, py + i * 7, 3.6, 0, 7);
          c.fill();
          c.fillStyle = "#0a1713";
          c.beginPath();
          c.arc(px + i * 7, py + i * 7, 1.5, 0, 7);
          c.fill();
        }
      }
    }
    c.strokeStyle = c.fillStyle = "#d9e2dc";
    c.lineWidth = 2;
    c.font = "600 17px Arial";
    for (let i = 0; i < 34; i++) {
      const x = r() * 960,
        y = r() * 980 + 20,
        w = 26 + r() * 60;
      c.strokeRect(x, y, w, 20 + r() * 26);
      c.fillText("RCUQ"[i % 4] + (100 + i), x, y - 5);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

/** An original interface drawing. It does not copy the printer's firmware UI. */
function screenTexture() {
  return shared("screen", () => {
    const [canvas, c] = sheet(1280, 720);
    const g = c.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, "#151a1d");
    g.addColorStop(1, "#0b0e10");
    c.fillStyle = g;
    c.fillRect(0, 0, 1280, 720);
    c.fillStyle = "#0a0c0e";
    c.fillRect(0, 0, 132, 720);
    ["#57d08a", "#59636a", "#59636a", "#59636a", "#59636a"].forEach((f, i) => {
      c.fillStyle = f;
      c.beginPath();
      c.roundRect(42, 70 + i * 122, 48, 48, 13);
      c.fill();
    });
    const card = (x: number, y: number, w: number, h: number) => {
      c.fillStyle = "#1f2629";
      c.beginPath();
      c.roundRect(x, y, w, h, 22);
      c.fill();
    };
    card(168, 40, 560, 640);
    c.strokeStyle = "#2f393d";
    c.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.moveTo(205 + i * 61, 450);
      c.lineTo(130 + i * 80, 520);
      c.stroke();
    }
    for (let i = 0; i < 42; i++) {
      const w = 82 + Math.sin(i * 0.17) * 42 + Math.cos(i * 0.09) * 18;
      c.fillStyle = `hsl(${148 - i}, 46%, ${36 + i * 0.7}%)`;
      c.fillRect(448 - w, 470 - i * 8.4, w * 2, 7);
    }
    c.fillStyle = "#e8eef0";
    c.font = "600 34px Arial";
    c.fillText("Sculpted vase", 205, 566);
    c.fillStyle = "#30393d";
    c.beginPath();
    c.roundRect(205, 600, 486, 16, 8);
    c.fill();
    c.fillStyle = "#57d08a";
    c.beginPath();
    c.roundRect(205, 600, 312, 16, 8);
    c.fill();
    c.fillStyle = "#9aa7ad";
    c.font = "26px Arial";
    c.fillText("64%", 205, 655);
    c.fillText("Layer 82 / 128", 520, 655);
    [
      ["LEFT NOZZLE", "220"],
      ["RIGHT NOZZLE", "140"],
      ["BED", "60"],
      ["CHAMBER", "38"],
    ].forEach(([label, value], i) => {
      const x = 760 + (i % 2) * 250,
        y = 40 + Math.floor(i / 2) * 220;
      card(x, y, 226, 196);
      c.fillStyle = "#93a0a6";
      c.font = "600 22px Arial";
      c.fillText(label, x + 24, y + 48);
      c.fillStyle = "#f1f5f6";
      c.font = "600 74px Arial";
      c.fillText(value, x + 22, y + 138);
      c.fillStyle = i < 2 ? "#ffb15c" : "#57d08a";
      c.fillRect(x + 24, y + 162, 90 + i * 20, 7);
    });
    card(760, 480, 476, 200);
    c.fillStyle = "#57d08a";
    c.beginPath();
    c.roundRect(790, 515, 200, 130, 20);
    c.fill();
    c.fillStyle = "#3b464b";
    c.beginPath();
    c.roundRect(1010, 515, 196, 130, 20);
    c.fill();
    c.fillStyle = "#0c1512";
    c.fillRect(868, 552, 16, 56);
    c.fillRect(896, 552, 16, 56);
    c.fillStyle = "#e8eef0";
    c.fillRect(1084, 556, 48, 48);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

export type Finish =
  | "powder" | "anodized" | "blackAnodized" | "steel"
  | "brushed" | "cast" | "black" | "satin" | "gloss" | "grey" | "rubber"
  | "glass" | "smoke" | "gold" | "pei" | "copper" | "brass" | "pcb" | "pcb2"
  | "chip" | "ptfe" | "ceramic" | "paper" | "carbon" | "perforated" | "led"
  | "ledGreen" | "screen" | "white" | "lens" | "silicone" | "kapton" | "label"
  | "filamentA" | "filamentB" | "wireRed" | "wireBlack" | "wireYellow"
  | "wireBlue" | "wireWhite" | "spoolGreen" | "spoolIvory" | "spoolBlue"
  | "spoolRust" | "clip" | "shell" | "gunmetal" | "tint" | "orange" | "sock"
  | "sheet" | "ledBlue";

type Spec = THREE.MeshPhysicalMaterialParameters & {
  grain?: number;
  brush?: number;
  tile?: number;
};
const specs: Record<Finish, Spec> = {
  powder: { color: "#34383b", metalness: 0.15, roughness: 0.55, grain: 0.22 },
  anodized: { color: "#b9bdbf", metalness: 0.9, roughness: 0.36, grain: 0.07 },
  blackAnodized: { color: "#3a3d3f", metalness: 0.7, roughness: 0.42, grain: 0.08 },
  steel: { color: "#d8dadb", metalness: 1, roughness: 0.22 },
  brushed: { color: "#bcc1c4", metalness: 1, roughness: 0.42, brush: 0.5 },
  cast: { color: "#a0a4a6", metalness: 0.8, roughness: 0.52, grain: 0.28 },
  black: { color: "#232526", metalness: 0.05, roughness: 0.55, grain: 0.14 },
  satin: { color: "#33373a", metalness: 0.06, roughness: 0.44, grain: 0.1 },
  gloss: { color: "#08090a", metalness: 0, roughness: 0.1 },
  grey: { color: "#5c6265", metalness: 0.08, roughness: 0.5, grain: 0.12 },
  rubber: { color: "#1b1c1d", metalness: 0, roughness: 0.85, grain: 0.2 },
  glass: { color: "#8fa09f", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.13, depthWrite: false },
  smoke: { color: "#1b1f21", metalness: 0, roughness: 0.06, transparent: true, opacity: 0.46, depthWrite: false },
  gold: { color: "#d8b064", metalness: 1, roughness: 0.26 },
  pei: { color: "#b8965a", metalness: 0.6, roughness: 0.5, tile: 2.2 },
  copper: { color: "#c98254", metalness: 1, roughness: 0.3, brush: 0.25 },
  brass: { color: "#c9a659", metalness: 1, roughness: 0.28 },
  pcb: { color: "#ffffff", metalness: 0.15, roughness: 0.38 },
  pcb2: { color: "#ffffff", metalness: 0.15, roughness: 0.38 },
  chip: { color: "#1b1c1e", metalness: 0.05, roughness: 0.48 },
  ptfe: { color: "#eef2f1", metalness: 0, roughness: 0.3, transparent: true, opacity: 0.5, depthWrite: false },
  ceramic: { color: "#ece7dc", metalness: 0, roughness: 0.45 },
  paper: { color: "#e6e1d2", metalness: 0, roughness: 0.9, grain: 0.4 },
  carbon: { color: "#1c1d1e", metalness: 0.1, roughness: 0.8, tile: 3 },
  perforated: { color: "#a9afb2", metalness: 0.9, roughness: 0.4, tile: 7 },
  led: { color: "#ffffff", emissive: "#f4f8ff", emissiveIntensity: 2.2, roughness: 0.5 },
  ledGreen: { color: "#7dff9f", emissive: "#4dff86", emissiveIntensity: 1.6, roughness: 0.5 },
  screen: { color: "#000000", emissive: "#ffffff", emissiveIntensity: 1.05, roughness: 0.14 },
  white: { color: "#e4e6e6", metalness: 0, roughness: 0.45, grain: 0.15 },
  lens: { color: "#0a0d1c", metalness: 0.1, roughness: 0.03, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8 },
  silicone: { color: "#4a4e51", metalness: 0, roughness: 0.75, grain: 0.08 },
  kapton: { color: "#b5762b", metalness: 0.1, roughness: 0.24 },
  label: { color: "#eceeec", metalness: 0, roughness: 0.5 },
  filamentA: { color: "#8bd06a", metalness: 0, roughness: 0.35 },
  filamentB: { color: "#7da3ea", metalness: 0, roughness: 0.35 },
  wireRed: { color: "#b33a2c", metalness: 0, roughness: 0.42 },
  wireBlack: { color: "#1b1c1d", metalness: 0, roughness: 0.42 },
  wireYellow: { color: "#d2a53a", metalness: 0, roughness: 0.42 },
  wireBlue: { color: "#3b6ea8", metalness: 0, roughness: 0.42 },
  wireWhite: { color: "#dcdcd8", metalness: 0, roughness: 0.42 },
  spoolGreen: { color: "#5fae56", metalness: 0, roughness: 0.34 },
  spoolIvory: { color: "#e3dcc6", metalness: 0, roughness: 0.34 },
  spoolBlue: { color: "#3f73b5", metalness: 0, roughness: 0.34 },
  spoolRust: { color: "#c05f34", metalness: 0, roughness: 0.34 },
  clip: { color: "#3f7fd0", metalness: 0, roughness: 0.4 },
  shell: { color: "#b3b8ba", metalness: 0.45, roughness: 0.42, grain: 0.07 },
  gunmetal: { color: "#6d7275", metalness: 0.65, roughness: 0.46, grain: 0.22 },
  tint: { color: "#3b3f41", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.3, depthWrite: false },
  orange: { color: "#e88a1c", metalness: 0, roughness: 0.42 },
  sock: { color: "#1d1f20", metalness: 0, roughness: 0.7, grain: 0.08 },
  sheet: { color: "#212425", metalness: 0.05, roughness: 0.62, grain: 0.1 },
  ledBlue: { color: "#8fb4ff", emissive: "#5b8cff", emissiveIntensity: 2, roughness: 0.4 },
};

/**
 * Ordinary alpha blending also fades reflections, which makes glass look like
 * tinted film. Raise alpha where the surface is reflecting so highlights stay.
 */
function reflectiveGlass(m: THREE.MeshPhysicalMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `#include <opaque_fragment>
      if (opacity > 0.1) {
        float shine = dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.3333));
        gl_FragColor.a = clamp(gl_FragColor.a + shine * 0.7, 0.0, 0.94);
      }`,
    );
  };
  m.customProgramCacheKey = () => "h2d-glass";
}

export function finish(key: Finish): THREE.MeshStandardMaterial {
  const { grain: g, brush, tile, ...params } = specs[key];
  const physical = Boolean(
    params.clearcoat || params.iridescence || key === "glass" || key === "tint" || key === "smoke",
  );
  const m = physical
    ? new THREE.MeshPhysicalMaterial(params)
    : new THREE.MeshStandardMaterial(params);
  m.name = key;
  if (g) {
    m.normalMap = grain();
    m.normalScale.setScalar(g);
  }
  if (brush) {
    m.normalMap = brushedNormal();
    m.normalScale.setScalar(brush);
    m.roughnessMap = brushedRough();
  }
  if (key === "steel" || key === "gloss") m.roughnessMap = smudge();
  if (key === "pei") {
    m.normalMap = peiNormal();
    m.map = peiColor();
    m.normalScale.setScalar(0.34);
  }
  if (key === "carbon") m.normalMap = granules();
  if (key === "perforated") m.map = perforation();
  if (key === "pcb") m.map = pcbTexture(5);
  if (key === "pcb2") m.map = pcbTexture(19);
  if (key === "screen") m.emissiveMap = screenTexture();
  if (key === "glass" || key === "tint" || key === "smoke")
    reflectiveGlass(m as THREE.MeshPhysicalMaterial);
  m.userData.tile = tile ?? 4.5;
  return uniform(m);
}
/** Texture repeats per scene unit, used when projecting UVs. */
export const tileOf = (key: Finish) => specs[key].tile ?? 4.5;
/** Finishes whose artwork maps once across the face instead of tiling. */
export const fitted = (key: Finish) =>
  key === "pcb" || key === "pcb2" || key === "screen";

export function textTexture(
  lines: string[],
  opts: { color?: string; background?: string; weight?: number; ratio?: number } = {},
) {
  const { color = "#d6dbde", background, weight = 600, ratio = 4 } = opts;
  return shared(JSON.stringify([lines, opts]), () => {
    const [canvas, c] = sheet(1024, Math.round(1024 / ratio));
    if (background) {
      c.fillStyle = background;
      c.fillRect(0, 0, canvas.width, canvas.height);
    }
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const row = canvas.height / lines.length;
    lines.forEach((line, i) => {
      let size = row * 0.74;
      c.font = `${weight} ${size}px "Space Grotesk", Arial, sans-serif`;
      const w = c.measureText(line).width;
      if (w > 960) size *= 960 / w;
      c.font = `${weight} ${size}px "Space Grotesk", Arial, sans-serif`;
      c.fillText(line, 512, row * (i + 0.53));
    });
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}
