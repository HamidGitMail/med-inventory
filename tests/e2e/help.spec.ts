import { test, expect } from "@playwright/test";
import { login } from "./helpers";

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
    await expect(page.locator("svg").first()).toBeVisible({ timeout: 10_000 });
  });

  test("business flow diagram has no overlapping or clipped text", async ({ page }) => {
    await page.goto("/help");
    const svg = page.locator('svg[id^="mermaid-"]');
    await expect(svg).toBeVisible({ timeout: 10_000 });

    const problems = await svg.evaluate((root) => {
      const box = (el: Element) => el.getBoundingClientRect();
      const overlaps = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const found: string[] = [];

      // Boxes, group titles and arrow labels must never sit on top of each other.
      const items = [...root.querySelectorAll("g.node, .cluster-label, g.edgeLabel")].filter(
        (el) => el.textContent?.trim()
      );
      items.forEach((a, i) => {
        for (const b of items.slice(i + 1)) {
          if (overlaps(box(a), box(b))) found.push(`${a.textContent} overlaps ${b.textContent}`);
        }
      });

      // Every label must fit inside its box.
      for (const node of root.querySelectorAll("g.node")) {
        const label = node.querySelector("text");
        const shape = node.querySelector("rect");
        if (!label || !shape) continue; // invisible spacer nodes have neither
        const l = box(label);
        const s = box(shape);
        if (l.left < s.left - 1 || l.right > s.right + 1 || l.top < s.top - 1 || l.bottom > s.bottom + 1) {
          found.push(`${node.textContent} spills out of its box`);
        }
      }
      return found;
    });

    expect(problems).toEqual([]);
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
