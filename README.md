# H2D Explorer

An independent interactive engineering exhibit for the **Bambu Lab H2D**. Rotate the printer, separate its assemblies, inspect individual components, and follow each technical claim back to official documentation.

**Public exhibit:** https://jez237.com/demos/h2d-explorer/

**Source:** https://github.com/jz237/h2d-explorer

## Run locally

Use Node.js 22.12+ (validated with Node 24) and npm.

```sh
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://127.0.0.1:5178`).

```sh
npm run build
npm run preview
```

The output is a static `dist/` folder. Relative asset paths allow deployment below a subdirectory. No API keys, accounts, database, backend, paid service or printer connection are required. Fonts use Google Fonts with local system fallbacks; the model has no remote asset dependencies.

## Explore

- **44 selectable assemblies** in nine categories, including a smoked toolhead front cover reconstructed from official service photographs, with text search, visibility controls, category isolation and ghosting.
- A six-step **How a print happens** tour: feed, heat, move, build, switch and cool. Each step frames and highlights its system, supplies official references and lets the visitor advance at their own pace. Finish or Escape restores the prior view; choosing a mode or component leaves the tour to explore freely.
- Exterior and visible assemblies shaped after official labelled photographs: wrap-around silver side shells with tinted windows, black fascia and glass, rear panel with louvred exhaust, clear smoked toolhead cover, die-cast extruder face, twin hotends in silicone socks, U-shaped cooling duct, sprung filament buffer and purge wiper. Flexible guide tubes keep their rear ends anchored while their inlet ends follow the moving carriage.
- **Studio rendering:** softbox reflections, physically based finishes (powder coat, anodized and brushed aluminum, ground steel, textured PEI, smoked glass, circuit boards), soft shadows and contact shading. All textures are drawn in code at load time.
- Auto / Balanced / High render quality. High adds ambient occlusion (N8AO), 4× antialiasing, 2048 px shadows and up to 2× pixel density. Auto uses Balanced in narrow viewers or after sustained slow frames, and a lighter setting without shadows when the browser has no GPU. `?quality=high` or `?quality=balanced` in the address sets it up front.
- **Graphite / Daylight** studio backdrops, and dashed assembly guide lines in the exploded view (Viewer settings).
- Selecting a part frames it to its own size, from its detailed side, and ghosts only the parts standing in front of it. Ghosted parts cast no shadow and can be clicked through.
- Staged **0–100% explosion**, auto explode, Home, camera reset and seven camera presets.
- Eleven visualization modes: Standard, Exploded, Toolhead (its own fifteen-part exploded view), Motion, Filament, Heat map, Airflow, Electronics, Maintenance, Print demo and Dual nozzle.
- Left/right filament paths, moving XY gantry and Z bed, a growing layer example, and a simplified left-nozzle lift with a model/support-material specimen.
- **Four-model print gallery:** lattice lantern, miniature castle, gear assembly and sculpted vase. Each has original layer paths; the nozzle follows exactly the paths used to reveal deposited geometry. Studies use 52–128 layers and 58–80 second teaching sequences. Scrub, pause, restart or jump to completion.
- **Walls & infill:** independently show outer walls, amber infill, blue supports and magenta travel paths. The castle demonstrates support under its gate arch; the other studies have no support paths. Travel traces show completed moves on the current layer. Visibility does not recalculate paths or timing.
- **Print cameras:** Printer overview, Follow nozzle, Focus on object and Inspect finished print. Tracking preserves the user's orbit offset. Finished inspection parks the print at the origin and hides the machine; restarting or scrubbing returns to object focus. Reduced motion also applies to these camera transitions.
- Source-linked component information, **40 searchable specifications**, official maintenance filters, a documentation library and a full accuracy statement.
- X/Y/Z clipping planes, label categories, screen-space label spacing, optional AMS 2 Pro, and GLB export.
- A front door that opens and closes, and links to any view: `?mode=toolhead&part=extruders`. The address follows the current mode and part.
- Responsive assembly drawer and inspector sheet, touch gestures, keyboard controls, focus styles and reduced-motion support.

Mouse: drag to orbit; right-drag to pan; scroll to zoom. Touch: one finger rotates; pinch zooms; two fingers pan. Click or double-click a part to frame it. The tree provides keyboard-accessible equivalents to canvas selection.

| Key      | Action                        |
| -------- | ----------------------------- |
| `/`      | Search components             |
| `H`      | Home / assemble               |
| `E`      | Explode                       |
| `L`      | Toggle labels                 |
| `Escape` | Clear inspection / close help |
| `?`      | Help                          |

Use Viewer settings to explicitly override the initial system reduced-motion preference. When reduced motion is active, continuous animations stay disabled and camera / explosion transitions are immediate.

## Architecture

React + TypeScript + Vite, Three.js, React Three Fiber, drei, Lucide. Animation uses the render loop rather than a separate animation library. React 19.2 is pinned to satisfy the installed Fiber peer range.

```text
src/
  App.tsx                         Viewer state and interface composition
  style.css                       Responsive engineering interface
  data/
    components.ts                 Component hierarchy and provenance
    specifications.ts             Searchable facts with source IDs
    sources.ts                    Canonical official URLs
    documentation.ts              Library groupings
    systemGuides.ts               Educational mode explanations
    printTour.ts                  Six source-linked conceptual print stages
    printGallery.ts               Print studies, feature colors and camera types
  scene/
    models.ts                     Original procedural component geometry
    kit.ts                        Solid-building toolkit; merges geometry by finish
    materials.ts                  Procedural finishes and textures
    Studio.tsx                    Lighting, reflections, backdrop and floor
    Effects.tsx                   Ambient occlusion and output (High only, lazy)
    Guides.tsx                    Assembly lines in the exploded view
    PrinterScene.tsx              Selections, animation and rendering
    printPaths.ts                 Lantern layer paths and synchronized nozzle/bed sampling
    printPatterns.ts              Gallery path generation, feature counts and sampling
    PrintDemo.tsx                  Incrementally revealed deposition geometry
    CameraRig.tsx                 Orbit controls and animated framing
    LabelLayout.tsx               Sparse label collision management
    explosionTransforms.ts        Staged assembly separation
    types.ts                      Typed viewer state and modes
  ui/
    Library.tsx                   Specifications, documents and accuracy pages
    SourceLink.tsx                Consistent links to evidence
    PrintTour.tsx                 Keyboard-accessible step navigation and notes
    PrintControls.tsx             Gallery, layer visibility, timeline and camera controls
tests/
  explorer.spec.ts                 Production-browser interaction tests
```

Geometry is generated once per scene mount and merged to one mesh per finish per part; pointer picking uses bounding-volume trees (three-mesh-bvh). The scene is lazy loaded, pixel ratio is capped at 2, transparent materials avoid depth writes, airflow uses instanced particles, and idle scenes render on demand. The core Three.js vendor chunk is large by design (about 197 KB gzip); it contains the renderer used by every 3D mode. Sparse labels are repositioned or hidden to avoid collisions. Model construction has no external texture/CAD loading phase, so loading feedback reports engine and geometry preparation instead of a fabricated network percentage.

## Sources and technical accuracy

Specifications reviewed **20 September 2026**; the model's appearance was compared with official photographs on **28 December 2026**. The primary numerical reference is the [official H2D technical data sheet](https://store.bblcdn.com/4731f4c55a/e8f62a86f5f24c42a764d3d528303526/TDS.pdf), linked from the [official H2D product page](https://eu.store.bambulab.com/products/h2d). Other primary references include:

- [Introduction to the H2D, with labelled photographs](https://wiki.bambulab.com/en/h2/manual/h2d-intro)
- [H2D maintenance](https://wiki.bambulab.com/en/h2/maintenance/period-maintenance)
- [H2D hotend specifications](https://us.store.bambulab.com/products/bambu-hotend-h2d)
- [Dual extruder service](https://wiki.bambulab.com/en/h2/maintenance/replace-dual-extruder-unit)
- [Intelligent detection](https://wiki.bambulab.com/en/h2/manual/intelligent-detection)
- [Printable range](https://wiki.bambulab.com/en/h2/manual/printable-range-for-dual-nozzles)
- [Official manuals](https://bambulab.com/en/support/documentation/961610223821189120)

Every displayed specification has a source ID that resolves to a retained URL. Component descriptions also retain references. Three important distinctions:

1. Single-nozzle volume is **325 × 320 × 325 mm**, shared dual-nozzle volume is **300 × 320 × 325 mm**, and combined coverage is **350 × 320 × 325 mm**. These are not interchangeable.
2. The **0.2 mm hotend option is stainless steel**. The 0.4/0.6/0.8 mm options on the referenced part page are hardened steel.
3. Monthly/quarterly maintenance is shortened for frequent high-temperature or engineering-material use. Filter-cover cleaning intervals are not filter-media life guarantees. “Daily” intentionally has no results because this guide did not verify a daily interval. Spool-count service tasks appear under Periodic.

### Model limitations

This is **not official Bambu Lab CAD**, a service disassembly sequence, a thermal simulation, a wiring diagram or a calibrated motion model. Do not use it to manufacture replacement parts or infer undocumented clearances. Published dimensions establish the overall exterior proportions; the component shapes, wall thicknesses, fasteners, boards, motors, ducts, sensor positions and internal transmission routes are reconstructed. No part is labeled factory-verified geometry.

The H2D has a shared dual-nozzle carriage. Official maintenance documentation describes the **left nozzle lift**. The animation exaggerates the lift and abstracts its mechanism and timing. It is not an IDEX machine. The X axis uses a linear rail; the Y axis uses rods; the bed has three Z rod/leadscrew sets.

Thermal colors indicate functional zones and published maxima. Airflow paths illustrate purpose, not measured velocities. The lantern paths, layer thickness and timing are educational, not slicer output or a fabrication-ready G-code file. The color gradient separates features visually and does not simulate filament changes. The support example is explanatory; it is not a material-specific printing recommendation. The optional AMS housing and feed curves are approximate. Laser/cutting modules and BirdsEye geometry are outside the model scope (the specifications identify the Laser Edition camera separately).

### 3D asset provenance

All displayed meshes are original parametric reconstructions. Searches for complete H2D CAD located community exterior references but did not establish an openly licensed complete internal assembly. No downloaded third-party CAD, proprietary engineering files or product images are redistributed. Reference photographs were used only to understand proportions, placement and finishes; none are included.

Use **Viewer settings → Export reconstructed GLB** to download an assembled reusable model. Component node names, accuracy classifications and source IDs remain in GLTF extras. The interface uses 100 mm per scene unit; the exported root converts those units to meters. Geometry stays editable in `models.ts`.

## Extend or correct the model

1. Add a `Part` record to `src/data/components.ts` with a stable ID, category, location, source IDs, accuracy label, local origin and explosion vector. Set `stage` and `stageEnd` to determine when it separates; `hinge` makes a panel swing instead of slide.
2. Implement its geometry as an entry in `builders` in `src/scene/models.ts`, using the `Kit` helpers. Shapes are centered on the record's origin; positions are `[x, y, z]`, with Y up and positive Z at the printer front. Avoid undocumented numeric precision.
3. Add new verified facts to `specifications.ts`. Each must reference an entry in `sources.ts`. Add a note when a number is a test-condition-dependent limit, a regional rating, or an accessory feature.
4. Link related part IDs and documented maintenance fields. Leave unknown dimensions, intervals and difficulty ratings absent rather than guessing.
5. If authorized CAD becomes available, import a GLB and preserve the stable component node IDs. Align its coordinate system and origins with the part records, retain its license/provenance, and only upgrade accuracy classifications supported by the new evidence.

## Validation

```sh
npm run build
npm test
```

Tests launch installed Google Chrome through Playwright against the production preview. They cover all modes, camera presets, clipping controls, part search and sources, isolate/restore, maintenance empty states, specs search, documentation, mobile drawer/sheet behavior, reduced motion, help focus and binary GLB structure/provenance. Screenshots and downloads go to ignored `work/`; failure traces go to ignored `test-results/`. Vite does not watch these directories, avoiding locked download issues on Windows.

The suite contains 22 browser tests and three path validation tests, including all six tour steps, Back / Finish / Escape, focus restoration, mobile layout, rendering quality, gallery selection, layer visibility, print cameras, scrubbing, restart and completion. Navigation checks verify uninterrupted printing during orbit, pan, wheel zoom, touch drag and pinch, while intentional part clicks remain selectable. Path checks cover every study's layers, bed bounds, continuity, feature counts, travel moves and nozzle/deposition alignment. Mobile checks use desktop Chrome emulation, not a physical phone or mobile GPU.

To test a published origin, set `TEST_BASE_URL` to the exhibit URL. The tests use the supplied base URL without launching a local preview.

## Publishing

The source repository builds independently. The production `dist/` payload is copied to `demos/h2d-explorer/` in the current `jz237/jez237-site` tree and published through that site's existing Cloudflare deployment. A demo card and project entry make it discoverable. Always start from current `origin/main`, preserve unrelated changes, and run the existing live-site deployment guard. The project does not create paid infrastructure.

The Bambu Lab name and H2D product designation identify the subject of this independent exhibit. No affiliation or endorsement is implied.
