import { test, expect } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";

test.describe("ChromaForge End-to-End Verification", () => {
  test("Boot -> Title Screen -> Settings -> Character Creator -> Forge -> Codex -> D&D Gauntlet", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");

    // 1. Boot screen appears and transitions cleanly (or skips on click) to Title Screen
    await page.evaluate(() => window.__CHROMAFORGE__.skipBoot());
    await expect(page.getByTestId("title-canvas")).toBeVisible();
    await expect(page.getByTestId("title-hero-pill")).toContainText("Kaelen");
    await expect(page.getByTestId("now-playing-badge")).toContainText("Embers of the Inked Realm");

    // 2. Open Settings Modal, pick Slash Wipe transition, CRT Scanlines & CC0 Audio Pack Mode
    await page.getByTestId("menu-settings").click();
    await expect(page.getByTestId("settings-modal")).toBeVisible();
    await page.getByTestId("sel-set-transition").selectOption("transitions/slash-wipe");
    await page.getByTestId("chk-set-crt").check();
    await page.getByTestId("sel-set-audio-mode").selectOption("cc0_pack");
    expect((await page.request.get("/audio/cc0/manifest.json")).status()).toBe(200);
    expect((await page.request.get("/audio/cc0/sword_slash.wav")).status()).toBe(200);
    await page.getByTestId("btn-settings-done").click();
    await expect(page.getByTestId("settings-modal")).toBeHidden();

    // 3. Navigate to Character Creator (with PixelFX transition), verify 10 classes, cosmetics & 3-slot relics
    await page.getByTestId("menu-character").click();
    await expect(page.getByTestId("character-canvas")).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("now-playing-badge")).toContainText("Hall of Archetypes");
    expect(await page.locator("#class-cards-grid .class-card").count()).toBe(10);
    await page.getByTestId("inp-hero-name").fill("Vexia");
    await page.getByTestId("class-card-chronomancer").click();
    await expect(page.getByTestId("char-ultimate-desc")).toContainText("Temporal Fracture");
    await page.getByTestId("sel-hero-headgear").selectOption("dragon_crest");
    await page.getByTestId("sel-hero-backgear").selectOption("wings");
    await page.getByTestId("sel-hero-aura").selectOption("flame");
    await page.getByTestId("sel-relic-sigil").selectOption("ember_fang");
    await page.getByTestId("sel-hero-familiar").selectOption("flying_skull");
    await page.getByTestId("btn-inc-int").click();
    await expect(page.getByTestId("stat-val-int")).toHaveText("16");
    await page.getByTestId("btn-test-d20").click();

    // 4. Navigate to Alchemical Move Forge, customize, Audit & Export Aseprite ZIP
    await page.getByTestId("tab-studio").click();
    await expect(page.getByTestId("studio-canvas")).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("now-playing-badge")).toContainText("Alchemist's Clockwork");
    await page.waitForTimeout(300);

    const hasPixels = await page.evaluate(() => {
      const st = window.__CHROMAFORGE__.getStudioStage();
      return st.frame.color.some((v) => v !== 0) && st.lastRenderMs < 20;
    });
    expect(hasPixels).toBe(true);

    await page.getByTestId("inp-move-name").fill("E2E Volt Nova");
    await page.getByTestId("sel-stance").selectOption("scythe_reap");
    await page.getByTestId("sel-palette").selectOption("cyber");
    await page.getByTestId("btn-random-oklch").click();

    await page.getByTestId("btn-run-audit").click();
    await expect(page.getByTestId("audit-output")).toContainText("PASS IK Reach");
    await expect(page.getByTestId("audit-output")).toContainText("PASS Determinism");

    await page.getByTestId("btn-save-slot-0").click();

    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("btn-export-zip").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain(".zip");
    const zipPath = await download.path();
    const unzipped = unzipSync(new Uint8Array(readFileSync(zipPath)));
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

    // 5. Verify 244 Effect Codex search & clean decimal duration formatting
    await page.getByTestId("tab-codex").click();
    await expect(page.getByTestId("codex-search")).toBeVisible({ timeout: 5000 });
    await page.getByTestId("codex-search").fill("frost");
    await expect(page.getByTestId("codex-grid")).toContainText("Frost");
    const codexText = await page.getByTestId("codex-grid").textContent();
    expect(codexText).not.toMatch(/\d\.\d{4,}s/);

    // 6. Enter D&D Gauntlet Campaign, verify Zero-Scroll Desktop Arena, Tactical Mode & Pause, cards, cast
    await page.getByTestId("tab-arena").click();
    await expect(page.getByTestId("arena-canvas")).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("now-playing-badge")).toContainText("Cinder Skirmish");
    await expect(page.getByTestId("enemy-hud-name")).toHaveText("Ember Sentinel");

    // Verify Zero-Scroll Desktop Arena (1280x720) — canvas, Move 1, Guard, and Overdrive fit cleanly above 720px!
    const arenaBox = await page.getByTestId("arena-canvas").boundingBox();
    const move0Box = await page.getByTestId("cast-move-0").boundingBox();
    const guardBox = await page.getByTestId("btn-hero-guard").boundingBox();
    const odBox = await page.getByTestId("btn-cast-overdrive").boundingBox();
    expect(arenaBox.y + arenaBox.height).toBeLessThanOrEqual(720);
    expect(move0Box.y + move0Box.height).toBeLessThanOrEqual(720);
    expect(guardBox.y + guardBox.height).toBeLessThanOrEqual(720);
    expect(odBox.y + odBox.height).toBeLessThanOrEqual(720);

    // Toggle Combat Pacing & Pause
    await page.getByTestId("btn-combat-pacing").click();
    await expect(page.getByTestId("btn-combat-pacing")).toContainText("Tactical Turn");
    await page.getByTestId("btn-arena-pause").click();
    await expect(page.getByTestId("btn-arena-pause")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("btn-arena-pause").click();
    await expect(page.getByTestId("btn-arena-pause")).toHaveAttribute("aria-pressed", "false");

    await page.getByTestId("btn-summon-familiar").click();
    await expect(page.getByTestId("familiar-badge")).toContainText("Cinder Skull");

    await expect(page.getByTestId("move-card-canvas-0")).toBeVisible();
    const cardHasPixels = await page.evaluate(() => {
      const c = document.querySelector("[data-testid='move-card-canvas-0']");
      const ctx = c.getContext("2d");
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > 40) return true;
      }
      return false;
    });
    expect(cardHasPixels).toBe(true);

    await page.getByTestId("btn-deploy-hazard").click();
    await expect(page.getByTestId("hazard-badge")).toContainText("Hazards: 1");

    await page.getByTestId("meta-card-0").click();
    await expect(page.getByTestId("active-metamagic-pill")).toBeVisible();

    await page.getByTestId("btn-open-booster").click();
    await expect(page.getByTestId("booster-modal")).toBeVisible();
    await page.getByTestId("booster-pick-0").click();
    await expect(page.getByTestId("booster-modal")).toBeHidden();

    const initialHpText = await page.getByTestId("enemy-hp-text").textContent();
    const initialHp = Number(initialHpText.split("/")[0].trim());

    await page.getByTestId("cast-move-0").click();
    await page.waitForTimeout(1500);

    const postHpText = await page.getByTestId("enemy-hp-text").textContent();
    const postHp = Number(postHpText.split("/")[0].trim());
    expect(postHp).toBeLessThan(initialHp);
    await expect(page.getByTestId("arena-dice-readout")).toContainText("d20:");

    // Charge Chroma Overdrive to 100% & trigger Class Ultimate finisher if enemy still stands
    if (!(await page.locator("#reward-modal").isVisible())) {
      await page.evaluate(() => window.__CHROMAFORGE__.getEncounter().addOverdrive(100));
      await page.waitForTimeout(120);
      await expect(page.getByTestId("hero-od-text")).toContainText("OVERDRIVE MAX");
      await page.getByTestId("btn-cast-overdrive").click();
      await page.waitForTimeout(1300);
    }

    // If a lucky Nat 20 + Counter-Interrupt defeated Ember Sentinel in one hit, claim reward & campfire
    if (await page.locator("#reward-modal").isVisible()) {
      await page.locator("#reward-choices button").first().click();
      await page.getByTestId("btn-next-floor").click();
      if (await page.locator("#dnd-encounter-modal").isVisible()) {
        await page.getByTestId("dnd-choice-0").click();
        await page.getByTestId("btn-dnd-continue").click();
      }
    }

    // 7. DM Campaign Studio: Live room preview, author custom dungeon, share #campaign= hash, playtest, and Daily Seed Run
    await page.getByTestId("tab-dm").click();
    await expect(page.getByTestId("inp-dm-title")).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("dm-preview-canvas")).toBeVisible();
    await page.waitForTimeout(250);
    const dmHasPixels = await page.evaluate(() => {
      const c = document.querySelector("[data-testid='dm-preview-canvas']");
      const ctx = c.getContext("2d");
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > 35) return true;
      }
      return false;
    });
    expect(dmHasPixels).toBe(true);
    await page.getByTestId("btn-dm-preview-attack").click();
    await page.getByTestId("inp-dm-title").fill("Obsidian Vault");
    await page.getByTestId("inp-dm-enemy-name").fill("Starforged Warden");
    await page.getByTestId("btn-dm-share").click();
    const campaignHash = await page.evaluate(() => window.location.hash);
    expect(campaignHash.startsWith("#campaign=")).toBe(true);

    await page.getByTestId("btn-dm-playtest").click();
    await expect(page.getByTestId("run-mode-badge")).toContainText("Obsidian Vault", { timeout: 5000 });
    await expect(page.getByTestId("enemy-hud-name")).toHaveText("Starforged Warden");

    await page.getByTestId("btn-daily-run").click();
    await expect(page.getByTestId("run-mode-badge")).toContainText("DAILY");

    // 8. Open Chronicles Trophy Codex & verify unlocked trophies (Familiar Bond & Dungeon Architect)
    await page.getByTestId("btn-open-trophies").click();
    await expect(page.getByTestId("trophy-modal")).toBeVisible();
    await expect(page.getByTestId("trophy-familiar_bond")).toContainText("UNLOCKED");
    await expect(page.getByTestId("trophy-dungeon_architect")).toContainText("UNLOCKED");
    await page.getByTestId("btn-close-trophies").click();

    expect(pageErrors).toEqual([]);
  });

  test("Mobile iPhone viewport: Title Screen, PWA manifest, bottom nav, touch targets & accessibility", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/?skipTitle=1");
    await expect(page.getByTestId("title-canvas")).toBeVisible();

    // 1. Check PWA manifest, service worker & iOS icon endpoints
    const manifestRes = await page.request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    expect((await manifestRes.json()).display).toBe("standalone");
    expect((await page.request.get("/icons/apple-touch-icon-180.png")).status()).toBe(200);
    expect((await page.request.get("/sw.js")).status()).toBe(200);

    // 2. Verify zero horizontal overflow on 390px Title Screen
    const titleOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(titleOverflow).toBe(false);

    // 3. Verify Title menu buttons meet >= 44px touch target
    const startBtnBox = await page.getByTestId("menu-start-campaign").boundingBox();
    expect(startBtnBox.height).toBeGreaterThanOrEqual(44);

    // 4. Verify Reduced Motion toggle disables transitions & camera shake
    const motionBtn = page.getByTestId("btn-motion-toggle");
    await expect(motionBtn).toHaveAttribute("aria-pressed", "false");
    await motionBtn.tap();
    await expect(motionBtn).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => window.__CHROMAFORGE__.isReducedMotion())).toBe(true);

    // 5. Navigate to Forge via mobile bottom nav & verify Studio canvas sits ABOVE left panel
    const mobStudioBtn = page.getByTestId("mob-tab-studio");
    expect((await mobStudioBtn.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await mobStudioBtn.tap();
    await expect(page.getByTestId("studio-canvas")).toBeVisible();

    const canvasBox = await page.getByTestId("studio-canvas").boundingBox();
    const panelBox = await page.locator(".panel-left").boundingBox();
    expect(canvasBox.y).toBeLessThan(panelBox.y);

    // 6. Navigate to Campaign via mobile bottom nav, verify zero overflow with Tactics Bar + Deck Bar, prime Metamagic & cast Move 1
    await page.getByTestId("mob-tab-arena").tap();
    await expect(page.getByTestId("arena-canvas")).toBeVisible();
    const arenaOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(arenaOverflow).toBe(false);
    expect((await page.getByTestId("btn-summon-familiar").boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect((await page.getByTestId("btn-deploy-hazard").boundingBox()).height).toBeGreaterThanOrEqual(44);

    await page.getByTestId("meta-card-0").tap();
    await expect(page.getByTestId("active-metamagic-pill")).toBeVisible();

    const move0 = page.getByTestId("cast-move-0");
    const logBox = await page.getByTestId("combat-log").boundingBox();
    const move0MobBox = await move0.boundingBox();
    expect(move0MobBox.height).toBeGreaterThanOrEqual(44);
    expect(move0MobBox.y).toBeGreaterThan(0);

    // Medium Laptop 1024x768 check inside a temporary page: Studio canvas must sit ABOVE left panel!
    const laptopPage = await context.newPage();
    await laptopPage.setViewportSize({ width: 1024, height: 768 });
    await laptopPage.goto("/?mode=studio");
    await expect(laptopPage.getByTestId("studio-canvas")).toBeVisible();
    const lapCanvas = await laptopPage.getByTestId("studio-canvas").boundingBox();
    const lapPanel = await laptopPage.locator(".panel-left").boundingBox();
    expect(lapCanvas.y).toBeLessThan(lapPanel.y);
    await laptopPage.close();
    void logBox;

    const enemyTrack = page.locator("#enemy-hp-track");
    const startVal = Number(await enemyTrack.getAttribute("aria-valuenow"));
    await move0.tap();
    await page.waitForTimeout(1400);
    const endVal = Number(await enemyTrack.getAttribute("aria-valuenow"));
    expect(endVal).toBeLessThan(startVal);

    // 7. Navigate back to Title via mobile bottom nav, check Trophies modal & DM Studio (zero overflow + >= 44px CTA)
    await page.getByTestId("mob-tab-title").tap();
    await page.getByTestId("menu-trophies").tap();
    await expect(page.getByTestId("trophy-modal")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByTestId("btn-close-trophies").tap();

    await page.getByTestId("menu-dm-studio").tap();
    await expect(page.getByTestId("btn-dm-playtest")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    expect((await page.getByTestId("btn-dm-playtest").boundingBox()).height).toBeGreaterThanOrEqual(44);

    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
