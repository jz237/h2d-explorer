import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test("complex print supports scrubbing, completion, restart and pause", async ({
  page,
}) => {
  await page
    .getByRole("toolbar")
    .getByRole("button", { name: "Print demo", exact: true })
    .click();
  const progress = page.getByRole("slider", {
    name: "Print progress",
    exact: true,
  });
  await progress.fill("65");
  await expect(progress).toHaveValue("65");
  await expect(
    page.getByRole("button", { name: "Play animation" }),
  ).toBeVisible();
  await page.waitForTimeout(400);
  await expect(progress).toHaveValue("65");
  await page.getByRole("button", { name: "Show finished print" }).click();
  await expect(progress).toHaveValue("100");
  await expect(page.getByText("Print complete", { exact: true })).toBeVisible();
  await page.screenshot({ path: "work/lantern-tested.png" });
  await page.getByRole("button", { name: "Restart print" }).click();
  await expect
    .poll(async () => Number(await progress.inputValue()))
    .toBeLessThan(10);
  await expect(
    page.getByRole("button", { name: "Pause animation" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause animation" }).click();
  const paused = await progress.inputValue();
  await page.waitForTimeout(400);
  await expect(progress).toHaveValue(paused);
});

test("mobile reduced-motion tour can inspect a finished lantern", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.getByRole("button", { name: "How a print happens" }).click();
  await page
    .getByRole("navigation", { name: "Print tour steps" })
    .getByRole("button", { name: "Build", exact: true })
    .click();
  await page.getByRole("button", { name: "Show finished print" }).click();
  await expect(
    page.getByRole("slider", { name: "Print progress", exact: true }),
  ).toHaveValue("100");
  await expect(
    page.getByRole("button", { name: "Play animation" }),
  ).toBeDisabled();
  const tour = page.getByRole("region", { name: "How a print happens" });
  await tour.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    tour.getByRole("heading", { name: "Give each nozzle a role" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("guided tour advances through six systems and restores the previous view", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("toolbar")
    .getByRole("button", { name: "Exploded", exact: true })
    .click();
  await page.getByRole("button", { name: "How a print happens" }).click();
  const tour = page.getByRole("region", { name: "How a print happens" });
  const titles = [
    "Follow the filament",
    "Turn filament into a melt",
    "Two axes guide one toolhead",
    "A shape grows one layer at a time",
    "Give each nozzle a role",
    "Manage heat around the print",
  ];
  for (let i = 0; i < titles.length; i++) {
    await expect(tour.getByRole("heading", { name: titles[i] })).toBeFocused();
    await expect(tour.locator('[aria-current="step"]')).toHaveCount(1);
    expect(await tour.getByRole("link").count()).toBeGreaterThan(0);
    if (i < titles.length - 1)
      await tour.getByRole("button", { name: "Next", exact: true }).click();
  }
  await tour.getByRole("button", { name: "Back", exact: true }).click();
  await expect(tour.getByRole("heading", { name: titles[4] })).toBeVisible();
  await tour.getByRole("button", { name: "06Cool" }).click();
  await tour.getByRole("button", { name: "Finish tour" }).click();
  await expect(tour).toHaveCount(0);
  await expect(
    page.getByRole("slider", { name: "Explosion percentage" }),
  ).toHaveValue("100");
  await expect(
    page.getByRole("button", { name: "How a print happens" }),
  ).toBeFocused();
});

test("mobile tour remains readable with reduced motion and quality controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: "How a print happens" }).click();
  const tour = page.getByRole("region", { name: "How a print happens" });
  await expect(
    page.getByRole("button", { name: "Play animation" }),
  ).toBeDisabled();
  await tour.getByRole("button", { name: "Move", exact: true }).click();
  await expect(
    tour.getByRole("heading", { name: "Two axes guide one toolhead" }),
  ).toBeVisible();
  const canvasBox = await page.locator("canvas").boundingBox();
  expect(canvasBox!.height).toBeGreaterThanOrEqual(240);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({ path: "work/tour-mobile.png" });
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
  await page
    .getByRole("button", { name: "Viewer settings and cross-section" })
    .click();
  await page
    .getByRole("combobox", { name: "Render quality" })
    .selectOption("Balanced");
  await expect(
    page.getByRole("combobox", { name: "Render quality" }),
  ).toHaveValue("Balanced");
  await expect
    .poll(() =>
      page
        .locator("canvas")
        .evaluate(
          (canvas) =>
            (canvas as HTMLCanvasElement).width /
            canvas.getBoundingClientRect().width,
        ),
    )
    .toBeCloseTo(1, 1);
});

test("switching modes leaves the tour and the new cover is selectable", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "How a print happens" }).click();
  await page
    .getByRole("toolbar")
    .getByRole("button", { name: "Standard", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "How a print happens" }),
  ).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Search components" })
    .fill("front cover");
  await page
    .getByRole("button", { name: "Toolhead front cover", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Toolhead front cover" }),
  ).toBeVisible();
});
test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(
    page.getByText("Constructing geometry and lighting…"),
  ).toHaveCount(0);
});
test("assembled viewer, responsive bounds and keyboard controls", async ({
  page,
}) => {
  await expect(
    page.getByRole("heading", { name: "Bambu Lab H2D" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBeTruthy();
  await page.keyboard.press("e");
  await expect(
    page.getByRole("slider", { name: "Explosion percentage" }),
  ).toHaveValue("100");
  await page.keyboard.press("h");
  await expect(
    page.getByRole("slider", { name: "Explosion percentage" }),
  ).toHaveValue("0");
  await page.keyboard.press("l");
  await expect(
    page.getByRole("button", { name: "Toggle labels" }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.screenshot({ path: "work/desktop.png" });
});
test("search selects and opens source-backed component; isolate and restore", async ({
  page,
}) => {
  await page.getByRole("textbox", { name: "Search components" }).fill("hotend");
  await page
    .getByRole("button", { name: "Left hotend & nozzle", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Left hotend & nozzle" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open documentation" }),
  ).toHaveAttribute("href", /bambulab.*hotend/);
  await page.getByRole("button", { name: "Isolate", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Restore all components" }),
  ).toBeVisible();
  await expect(page.locator(".tree-footer")).toContainText(
    "1 components shown",
  );
  await page.getByRole("button", { name: "Restore all components" }).click();
  await page
    .getByRole("button", { name: "Related parts", exact: true })
    .click();
  await expect(page.locator(".filter-chip")).toBeVisible();
});
test("all visualization modes render without runtime errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const name of [
    "Exploded",
    "Toolhead",
    "Motion",
    "Filament",
    "Heat map",
    "Airflow",
    "Electronics",
    "Maintenance",
    "Print demo",
    "Dual nozzle",
    "Standard",
  ]) {
    await page
      .getByRole("toolbar", { name: "Visualization modes" })
      .getByRole("button", { name, exact: true })
      .click();
    await expect(
      page.getByRole("toolbar").getByRole("button", { name, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(250);
  }
  expect(errors).toEqual([]);
});
test("camera presets, cutaway and maintenance intervals", async ({ page }) => {
  for (const view of [
    "Front",
    "Rear",
    "Left",
    "Right",
    "Top",
    "Interior",
    "Perspective",
  ])
    await page.getByLabel("Camera view").selectOption(view);
  await page
    .getByRole("button", { name: "Viewer settings and cross-section" })
    .click();
  for (const axis of ["X", "Y", "Z"]) {
    await page.getByLabel("Section axis").selectOption(axis);
    await page
      .getByRole("slider", { name: "Section position", exact: true })
      .fill("0.4");
  }
  await page.getByLabel("Section axis").selectOption("Off");
  await page.getByRole("button", { name: "Close settings" }).click();
  await page
    .getByRole("toolbar")
    .getByRole("button", { name: "Maintenance", exact: true })
    .click();
  await page.getByLabel("Maintenance interval").selectOption("Daily");
  await expect(
    page.getByText("No verified tasks in this interval."),
  ).toBeVisible();
  await page.getByLabel("Maintenance interval").selectOption("Weekly");
  await expect(
    page.locator(".category-name").filter({ hasText: "Dual toolhead" }),
  ).toBeVisible();
});
test("specifications and document library remain searchable and source-linked", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Specifications", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Search specifications" })
    .fill("nozzle");
  await expect(page.getByRole("table")).toContainText("Stainless steel");
  await expect(
    page.getByRole("table").getByRole("link").first(),
  ).toHaveAttribute("href", /^https:\/\//);
  await page
    .getByRole("textbox", { name: "Search specifications" })
    .fill("nonsense-no-result");
  await expect(
    page.getByText("No matching specifications. Try a broader term."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Documentation", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: /H2D technical data sheet/ }),
  ).toHaveAttribute("href", /TDS.pdf$/);
  await page
    .getByRole("button", { name: "Sources & accuracy", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Asset provenance" }),
  ).toBeVisible();
});
test("export is a valid GLB with named reconstructed components", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Viewer settings and cross-section" })
    .click();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export reconstructed GLB" }).click();
  const download = await waiting;
  await download.saveAs("work/h2d-test.glb");
  const data = readFileSync("work/h2d-test.glb");
  expect(data.toString("utf8", 0, 4)).toBe("glTF");
  expect(data.readUInt32LE(4)).toBe(2);
  const jsonLength = data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
  expect(
    gltf.nodes.some((n: { name: string }) => n.name === "hotend-left"),
  ).toBeTruthy();
  expect(
    gltf.nodes.some(
      (n: { extras?: { accuracy: string } }) =>
        n.extras?.accuracy === "Approximate geometry",
    ),
  ).toBeTruthy();
});
test("mobile tree, inspector sheet and touch-sized viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Open assembly tree" }).click();
  await page.getByRole("textbox", { name: "Search components" }).fill("filter");
  await page
    .getByRole("button", { name: "Air filter assembly", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Air filter assembly" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page.screenshot({ path: "work/mobile.png" });
});
test("reduced motion and help focus are respected", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  await page
    .getByRole("toolbar")
    .getByRole("button", { name: "Motion", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Play animation" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Help and keyboard shortcuts" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("studio backdrop, guide lines and High quality keep rendering", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/net::/.test(m.text())) errors.push(m.text());
  });
  await page.goto("./?quality=high");
  await page
    .getByRole("button", { name: "Viewer settings and cross-section" })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Render quality" }),
  ).toHaveValue("High");
  await page.getByLabel("Studio backdrop").selectOption("Daylight");
  await expect(page.locator(".scene-area")).toHaveClass(/backdrop-daylight/);
  await page.getByLabel("Assembly guide lines").uncheck();
  await page.getByRole("button", { name: "Close settings" }).click();
  // Home keeps how the visitor likes to look at things.
  await page.keyboard.press("h");
  await expect(page.locator(".scene-area")).toHaveClass(/backdrop-daylight/);
  await page.waitForTimeout(1200);
  const brightness = await page
    .locator("canvas")
    .screenshot()
    .then((png) =>
      page.evaluate(async (data) => {
        const image = new Image();
        image.src = "data:image/png;base64," + data;
        await image.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 32;
        const x = c.getContext("2d")!;
        x.drawImage(image, 0, 0, 32, 32);
        return x.getImageData(0, 0, 32, 32).data.reduce((a, b) => a + b, 0) / 4096;
      }, png.toString("base64")),
    );
  expect(brightness).toBeGreaterThan(130);
  expect(errors).toEqual([]);
});
test("separating by slider reframes once and reassembles", async ({ page }) => {
  const slider = page.getByRole("slider", { name: "Explosion percentage" });
  await slider.fill("60");
  await expect(slider).toHaveValue("60");
  await expect(
    page
      .getByRole("toolbar")
      .getByRole("button", { name: "Exploded", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Reset explosion" }).click();
  await expect(slider).toHaveValue("0");
});
test("toolhead has its own exploded view and slider", async ({ page }) => {
  const mode = (name: string) =>
    page.getByRole("toolbar").getByRole("button", { name, exact: true });
  const slider = page.getByRole("slider", { name: "Explosion percentage" });
  await mode("Toolhead").click();
  await expect(slider).toHaveValue("100");
  await expect(page.getByText("Open up the toolhead")).toBeVisible();
  await expect(page).toHaveURL(/mode=toolhead/);
  // The slider closes the toolhead rather than switching to the whole printer.
  await slider.fill("40");
  await expect(mode("Toolhead")).toHaveAttribute("aria-pressed", "true");
  // A part that is not on the carriage leaves for the assembled printer.
  await page
    .getByRole("textbox", { name: "Search components" })
    .fill("build plate");
  await page
    .getByRole("button", { name: "Removable build plate", exact: true })
    .click();
  await expect(mode("Standard")).toHaveAttribute("aria-pressed", "true");
  await expect(slider).toHaveValue("0");
});
test("front door opens from the button and the D key", async ({ page }) => {
  const door = page.getByRole("button", { name: "Open the front door" });
  await expect(door).toHaveAttribute("aria-pressed", "false");
  await door.click();
  await expect(door).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("d");
  await expect(door).toHaveAttribute("aria-pressed", "false");
});
test("links open on a mode and part, and ignore unknown ones", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?mode=toolhead&part=extruders");
  await expect(
    page.getByRole("heading", { name: "Dual extruder unit" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("toolbar")
      .getByRole("button", { name: "Toolhead", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/?mode=nope&part=constructor");
  await expect(
    page.getByRole("heading", { name: "Meet the H2D." }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/mode=|part=/);
  expect(errors).toEqual([]);
});
