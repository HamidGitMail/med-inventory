import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

/** Labels that spill out of their box, and boxes that sit on top of each other. */
function layoutProblems(page: Page, selector: string) {
  return page.locator(selector).evaluate((svg) => {
    const nodes = [...svg.querySelectorAll("g.node")].map((node) => ({
      text: node.textContent?.trim() ?? "",
      box: node.querySelector("rect, polygon, path, circle")!.getBoundingClientRect(),
      labels: [...node.querySelectorAll("text")].map((t) => t.getBoundingClientRect()),
    }));
    const problems: string[] = [];
    nodes.forEach((a, i) => {
      if (a.labels.length === 0) problems.push(`no label found: ${a.text}`);
      if (a.labels.some((l) => l.left < a.box.left - 1 || l.right > a.box.right + 1))
        problems.push(`text overflows: ${a.text}`);
      for (const b of nodes.slice(i + 1)) {
        const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (x > 1 && y > 1) problems.push(`boxes overlap: ${a.text} / ${b.text}`);
      }
    });
    return problems;
  });
}

// ---------------------------------------------------------------------------
// Static: every help diagram renders without overlapping text or boxes
// ---------------------------------------------------------------------------

test("help diagrams render without overlapping text or boxes", async ({ page }) => {
  const { businessFlowDiagram } = await import("../../src/help/business-flow");
  const { mermaidConfig } = await import("../../src/components/help/mermaid-config");
  const { allScreenSlugs, loadScreenHelp } = await import("../../src/help/index");

  const charts: [string, string][] = [["business flow", businessFlowDiagram]];
  for (const slug of allScreenSlugs()) {
    const workflow = (await loadScreenHelp(slug))?.workflow;
    if (workflow) charts.push([slug, workflow]);
  }

  // A wide font, so a box sized with any other font is too small for its text.
  const font = "'Courier New', monospace";
  await page.setContent(`<body style="font-family: ${font}; line-height: 1.5"><div id="d"></div></body>`);
  await page.addScriptTag({ path: path.resolve(__dirname, "../../node_modules/mermaid/dist/mermaid.min.js") });

  for (const [name, chart] of charts) {
    await page.evaluate(
      async ([config, source]) => {
        const { mermaid } = window as unknown as { mermaid: typeof import("mermaid").default };
        mermaid.initialize(config);
        document.getElementById("d")!.innerHTML = (await mermaid.render("chart", source)).svg;
      },
      [mermaidConfig(font), chart] as const
    );
    expect(await layoutProblems(page, "#d svg"), name).toEqual([]);
  }
});

// ---------------------------------------------------------------------------
// Static: every screen with guide data has a help content file
// ---------------------------------------------------------------------------

test("every guided screen has a help content file", async () => {
  const { screenGuides } = await import(
    "../../src/components/guide/guide-data"
  );
  const { allScreenSlugs } = await import("../../src/help/index");

  const guidedPaths = Object.keys(screenGuides);
  const helpPaths = allScreenSlugs();

  const missing = guidedPaths.filter((p) => !helpPaths.includes(p));
  expect(
    missing,
    `Screens with guide data but no help file: ${missing.join(", ")}`
  ).toHaveLength(0);
});

// ---------------------------------------------------------------------------
// Static: every data-guide target in guide-data exists in a component file
// ---------------------------------------------------------------------------

test("every guide step target matches a data-guide attribute in source", async () => {
  const fs = await import("fs/promises");
  const path = await import("path");
  const { screenGuides } = await import(
    "../../src/components/guide/guide-data"
  );

  // Collect all data-guide="..." values from src/ .tsx files
  const srcDir = path.resolve(__dirname, "../../src");

  async function findFiles(dir: string): Promise<string[]> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory() && e.name !== "node_modules") {
        files.push(...(await findFiles(full)));
      } else if (e.name.endsWith(".tsx")) {
        files.push(full);
      }
    }
    return files;
  }

  const tsxFiles = await findFiles(srcDir);
  const allGuideIds = new Set<string>();
  const re = /data-guide="([^"]+)"/g;

  for (const file of tsxFiles) {
    const content = await fs.readFile(file, "utf8");
    let match: RegExpExecArray | null;
    while ((match = re.exec(content)) !== null) {
      allGuideIds.add(match[1]);
    }
  }

  const missingTargets: string[] = [];
  for (const [screenPath, guide] of Object.entries(screenGuides)) {
    for (const step of guide.steps) {
      if (step.target && !allGuideIds.has(step.target)) {
        missingTargets.push(`${screenPath}: "${step.target}"`);
      }
    }
  }

  expect(
    missingTargets,
    `Guide steps targeting non-existent data-guide attributes:\n${missingTargets.join("\n")}`
  ).toHaveLength(0);
});

// ---------------------------------------------------------------------------
// E2E: Help panel opens and closes
// ---------------------------------------------------------------------------

test.describe("help panel", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("? button opens help panel, Escape closes it", async ({ page }) => {
    await page.goto("/items");
    await page.waitForLoadState("networkidle");

    // Click the ? button in TopBar
    const helpBtn = page.locator('button[aria-label="Help"]').first();
    await expect(helpBtn).toBeVisible();
    await helpBtn.click();

    // Panel opens with screen title
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("text=Field reference")).toBeVisible();

    // Press Escape to close
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  });

  test("F1 opens help panel", async ({ page }) => {
    await page.goto("/accounts");
    await page.waitForLoadState("networkidle");

    await page.keyboard.press("F1");
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("text=Accounts")).toBeVisible();
  });

  test("help panel shows correct content per screen", async ({ page }) => {
    await page.goto("/payments");
    await page.waitForLoadState("networkidle");

    await page.keyboard.press("F1");
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("text=Payments")).toBeVisible();
    await expect(dialog.locator("text=Allocate")).toBeVisible();
  });

  test("'no content' fallback on the help page itself", async ({ page }) => {
    await page.goto("/help");
    await page.waitForLoadState("networkidle");

    await page.keyboard.press("F1");
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("text=No help content")).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// E2E: Help Center page
// ---------------------------------------------------------------------------

test.describe("help center", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("Help Center renders heading and screen list", async ({ page }) => {
    await page.goto("/help");
    await expect(
      page.getByRole("heading", { name: "Help Center" })
    ).toBeVisible();
    await expect(page.locator("text=All Screens")).toBeVisible();
    await expect(page.locator("text=Glossary")).toBeVisible();
  });

  test("search filters screens and glossary", async ({ page }) => {
    await page.goto("/help");
    const searchInput = page.locator('input[type="search"]');
    await searchInput.fill("retainer");

    // Should show Retainers in filtered screens
    await expect(page.locator('a[href="/retainers"]')).toBeVisible();
    // Should filter glossary too
    await expect(page.locator("text=advance payment")).toBeVisible();
  });

  test("business flow diagram renders", async ({ page }) => {
    await page.goto("/help");
    // Mermaid renders SVG
    const diagram = page.locator('svg[id^="mermaid-"]');
    await expect(diagram).toBeVisible({ timeout: 10_000 });
    expect(await layoutProblems(page, 'svg[id^="mermaid-"]')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// E2E: Tour auto-offer on first visit
// ---------------------------------------------------------------------------

test.describe("tour auto-offer", () => {
  test("auto-opens on first visit, remembers dismissal", async ({ page }) => {
    await login(page);

    // Clear any existing dismissal state
    await page.evaluate(() => {
      localStorage.removeItem("hb-guide-dismissed");
    });

    await page.goto("/items");
    await page.waitForLoadState("networkidle");

    // The tour dialog should auto-open after a brief delay
    const tourDialog = page.locator('dialog:has(button:has-text("Skip"))');
    await expect(tourDialog).toBeVisible({ timeout: 5_000 });

    // Click "Don't show again"
    const dontShow = page.locator('button:has-text("Don\'t show again")');
    if (await dontShow.isVisible().catch(() => false)) {
      await dontShow.click();
    }

    // Reload — tour should NOT auto-open
    await page.goto("/items");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await expect(tourDialog).not.toBeVisible();
  });
});
