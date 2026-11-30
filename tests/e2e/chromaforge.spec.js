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
});
