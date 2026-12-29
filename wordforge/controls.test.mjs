import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const game = loadGameLogic(import.meta.dirname);
const players = [
  { id: "a", name: "Ada" },
  { id: "b", name: "Bo" },
];
const s = game.setup({ players, random: createSeededRandom(42) });
// The stock screenshot harness supplies projections only. Include the same
// classic game script as the platform to exercise real-time validation, too.
const markup = buildTestHtml({
  rawHtml: read("index.html"),
  additionalFiles: {
    "motion.js": read("../scripts/vendor/motion-v12.38.0.min.js"),
    "arcade.js": read("../scripts/vendor/arcade-v1.js"),
    "game.js": read("game.js"),
  },
});
async function sandbox(browser, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  await page.setContent(
    '<style>*{margin:0;border:none}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts"></iframe>',
  );
  await page.locator("iframe").evaluate((el, html) => {
    el.srcdoc = html;
  }, markup);
  const frame = page.frames()[1];
  await frame.locator("dialog").waitFor({ state: "attached" });
  async function push(state, id) {
    const options = game.opportunities(state, id)[0]?.decision.options ?? [];
    await frame.evaluate(
      (data) => window["__playgentPush"](...data),
      [game.project(state, id).view, options, id, players, null],
    );
  }
  await push(s, "a");
  return { page, frame, push };
}
await test("mouse and keyboard produce the same placement in a sandbox, with no draft leak to a spectator", async (t) => {
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
  });
  await Promise.all(
    ["mouse", "keyboard"].map(async (method) => {
      const mobile = method === "mouse";
      const { page, frame, push } = await sandbox(
        browser,
        mobile ? 375 : 1100,
        mobile ? 667 : 720,
      );
      if (mobile) {
        const fits = () =>
          frame
            .locator("#confirm")
            .evaluate(
              (el) => el.getBoundingClientRect().bottom <= window.innerHeight,
            );
        assert.ok(await fits());
        await page.setViewportSize({ width: 375, height: 721 });
        assert.ok(await fits());
        await frame.locator("#c39").click();
        await frame.locator("#t4").click();
        await frame.locator("#t0").click();
        await push(s, "a");
        assert.equal(await frame.locator(".draft").count(), 2);
        await frame.locator("#t6").click();
        assert.equal(await frame.locator("#confirm").innerText(), "Forge +8");
        await frame.locator("#confirm").click();
      } else {
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter");
        assert.equal(await frame.locator("dialog").isVisible(), true);
        await page.keyboard.press("Escape");
        await page.keyboard.press("ArrowLeft");
        await page.keyboard.type("ct");
        await page.keyboard.press("Enter");
        assert.equal(
          await frame.evaluate(() => window["__lastAction"]),
          undefined,
        );
        await page.keyboard.press("Backspace");
        await page.keyboard.type("at");
        await page.keyboard.press("Enter");
      }
      const d = await frame.evaluate(() => window["__lastAction"]);
      assert.deepEqual(d, { type: "place", turn: 0, move: "D5>CAT" });
      await push(s, null);
      assert.equal(await frame.locator(".rack").count(), 0);
      assert.equal(await frame.locator(".draft").count(), 0);
      const after = game.apply(s, "a", d);
      await push(after, "b");
      assert.equal(await frame.locator(".hot").count(), 3);
      await frame.locator("#hint").click();
      await frame.locator("#confirm").click();
      assert.equal(
        game.validate(
          after,
          "b",
          await frame.evaluate(() => window["__lastAction"]),
        ).ok,
        true,
      );
      assert.deepEqual(
        await frame.evaluate(() => window["__playgentSoundFailures"]),
        [],
      );
      assert.deepEqual(
        await frame.evaluate(() => window["__playgentCheckLayout"]()),
        [],
      );
      await page.close();
    }),
  );
});

await test("cancel, shuffle, invalid placement, replayed state and selective exchange", async (t) => {
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
  });
  const { frame, page, push } = await sandbox(browser, 320, 640);
  await frame.locator("#shuffle").click();
  await frame.locator("#pass").click();
  await frame.locator("#cancel").click();
  await frame.locator("#c0").click();
  await page.keyboard.type("cat");
  assert.equal(await frame.locator("#confirm").isDisabled(), true);
  await page.keyboard.press("Escape");
  await frame.locator("#exchange").click();
  await page.keyboard.type("mc");
  await push(s, "a");
  assert.equal(await frame.locator(".picked").count(), 2);
  await page.keyboard.press("Enter");
  assert.deepEqual(await frame.evaluate(() => window["__lastAction"]), {
    type: "exchange",
    turn: 0,
    letters: "MC",
  });
  assert.deepEqual(
    await frame.evaluate(() => window["__playgentCheckLayout"]()),
    [],
  );
});
