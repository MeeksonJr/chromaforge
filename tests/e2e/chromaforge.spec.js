import { test, expect } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";

test.describe("ChromaForge End-to-End Verification", () => {
  test("Studio forging, QA Audit, Aseprite ZIP export, Codex & Gauntlet Arena combat", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(page.getByTestId("studio-canvas")).toBeVisible();

    // 1. Wait a few frames and verify live pixel buffer & render telemetry
    await page.waitForTimeout(350);
    const hasPixels = await page.evaluate(() => {
      const st = window.__CHROMAFORGE__.getStudioStage();
      return st.frame.color.some((v) => v !== 0) && st.lastRenderMs < 20;
    });
    expect(hasPixels).toBe(true);

    // 2. Customize a move in the Alchemical Move Forge
    await page.getByTestId("inp-move-name").fill("E2E Volt Nova");
    await page.getByTestId("sel-stance").selectOption("scythe_reap");
    await page.getByTestId("sel-palette").selectOption("cyber");
    await page.getByTestId("btn-random-oklch").click();

    // 3. Run in-browser PixelFX QA Audit
    await page.getByTestId("btn-run-audit").click();
    await expect(page.getByTestId("audit-output")).toContainText("PASS IK Reach");
    await expect(page.getByTestId("audit-output")).toContainText("PASS Determinism");

    // 4. Save to Grimoire Slot 1
    await page.getByTestId("btn-save-slot-0").click();

    // 5. Export Aseprite & Code Bundle (.zip) and validate archive contents
    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("btn-export-zip").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain(".zip");
    const zipPath = await download.path();
    const zipBuf = new Uint8Array(readFileSync(zipPath));
    const unzipped = unzipSync(zipBuf);
    const names = Object.keys(unzipped);
    expect(names.some((n) => n.endsWith(".png") && n !== "contact.png")).toBe(true);
    expect(names.some((n) => n.endsWith(".json") && n !== "recipe.json")).toBe(true);
    expect(names).toContain("contact.png");
    expect(names.some((n) => n.endsWith(".js"))).toBe(true);
    expect(names.some((n) => n.endsWith(".wav"))).toBe(true);

    const jsonEntry = names.find((n) => n.endsWith(".json") && n !== "recipe.json");
    const asepriteJson = JSON.parse(strFromU8(unzipped[jsonEntry]));
    expect(asepriteJson.frames.length).toBeGreaterThan(4);
    expect(asepriteJson.meta.pixelfx.act).toBeDefined();

    // 6. Verify 244 Effect Codex search
    await page.getByTestId("tab-codex").click();
    await page.getByTestId("codex-search").fill("frost");
    await expect(page.getByTestId("codex-grid")).toContainText("Frost");

    // 7. Enter Shimmering Gauntlet Arena & cast forged move
    await page.getByTestId("tab-arena").click();
    await expect(page.getByTestId("arena-canvas")).toBeVisible();
    await expect(page.getByTestId("enemy-hud-name")).toHaveText("Ember Sentinel");

    const initialHpText = await page.getByTestId("enemy-hp-text").textContent();
    const initialHp = Number(initialHpText.split("/")[0].trim());

    await page.getByTestId("cast-move-0").click();
    await page.waitForTimeout(1400);

    const postHpText = await page.getByTestId("enemy-hp-text").textContent();
    const postHp = Number(postHpText.split("/")[0].trim());
    expect(postHp).toBeLessThan(initialHp);

    expect(pageErrors).toEqual([]);
  });

  test("Mobile iPhone viewport, PWA manifest, touch targets & accessibility", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(page.getByTestId("studio-canvas")).toBeVisible();

    // 1. Check PWA manifest, service worker & iOS icon endpoints
    const manifestRes = await page.request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe("standalone");

    const appleIconRes = await page.request.get("/icons/apple-touch-icon-180.png");
    expect(appleIconRes.status()).toBe(200);

    const swRes = await page.request.get("/sw.js");
    expect(swRes.status()).toBe(200);

    // 2. Verify zero horizontal overflow on 390px viewport
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // 3. Verify Studio Canvas is stacked ABOVE the Recipe panel on mobile
    const canvasBox = await page.getByTestId("studio-canvas").boundingBox();
    const panelBox = await page.locator(".panel-left").boundingBox();
    expect(canvasBox.y).toBeLessThan(panelBox.y);

    // 4. Verify Reduced Motion accessibility toggle
    const motionBtn = page.getByTestId("btn-motion-toggle");
    await expect(motionBtn).toHaveAttribute("aria-pressed", "false");
    await motionBtn.tap();
    await expect(motionBtn).toHaveAttribute("aria-pressed", "true");
    const reduced = await page.evaluate(() => window.__CHROMAFORGE__.isReducedMotion());
    expect(reduced).toBe(true);

    // 5. Tap mobile bottom navigation -> Gauntlet Arena (>= 44px touch target)
    const mobArenaBtn = page.getByTestId("mob-tab-arena");
    const mobBtnBox = await mobArenaBtn.boundingBox();
    expect(mobBtnBox.height).toBeGreaterThanOrEqual(44);
    await mobArenaBtn.tap();

    await expect(page.getByTestId("arena-canvas")).toBeVisible();
    await expect(mobArenaBtn).toHaveAttribute("aria-selected", "true");

    // 6. Verify move cards meet >= 44px touch height and update ARIA progressbar on cast
    const move0 = page.getByTestId("cast-move-0");
    const moveBox = await move0.boundingBox();
    expect(moveBox.height).toBeGreaterThanOrEqual(44);

    const enemyTrack = page.locator("#enemy-hp-track");
    const startVal = Number(await enemyTrack.getAttribute("aria-valuenow"));
    await move0.tap();
    await page.waitForTimeout(1400);
    const endVal = Number(await enemyTrack.getAttribute("aria-valuenow"));
    expect(endVal).toBeLessThan(startVal);

    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
