import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
function read(file) {
  return readFileSync(new URL(file, import.meta.url), "utf8");
}
const html = buildTestHtml({
  rawHtml: read("./index.html"),
  libraries: ["motion", "arcade"],
  additionalFiles: {},
  usesPixi: false,
  hasPixiLib: false,
})
  .replace(
    '<script src="/lib/arcade.js"></script>',
    () => "<script>" + read("../scripts/vendor/arcade-v1.js") + "</script>",
  )
  .replace(
    '<script src="/lib/motion.js"></script>',
    () =>
      "<script>" +
      read("../scripts/vendor/motion-v12.38.0.min.js") +
      "</script>",
  );

const players = Array.from({ length: 6 }, (_, i) => ({
  id: "p" + i,
  name: "Very long name " + i + " <b>test</b>",
}));
const state = game.setup({ players, random: createSeededRandom(42) });
const actor = players[state.actor].id;
const push = (page, s = state, id = actor) =>
  page.evaluate(
    ([view, actions, player, seats]) => {
      window["__playgentPush"](view, actions, player, seats, null);
    },
    [
      game.project(s, id).view,
      game.opportunities(s, id)[0]?.decision.options ?? [],
      id,
      players,
    ],
  );

await test("mouse and keyboard reach the same raise, retain drafts, reject invalid totals and show all hands only to spectators", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.setContent(html);
  await push(page);
  await page.getByRole("button", { name: "Pot", exact: true }).click();
  await page.getByRole("button", { name: "Raise to 70" }).click();
  const mouse = await page.evaluate(() => window["__lastAction"]);
  assert.deepEqual(mouse, { type: "raise", to: 70 });
  assert.equal(game.validate(state, actor, mouse).ok, true);
  await page.reload();
  await page.setContent(html);
  await push(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.ok(await page.locator("dialog").isVisible());
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  assert.ok(
    await page
      .locator("#total")
      .evaluate((el) => el === document.activeElement),
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.type("39");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => window["__lastAction"]), undefined);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("70");
  await push(page);
  assert.equal(await page.locator("#total").inputValue(), "70");
  await page.keyboard.press("Enter");
  const keyboard = await page.evaluate(() => window["__lastAction"]);
  assert.deepEqual(keyboard, mouse);
  const next = game.apply(state, actor, keyboard);
  await push(page, next);
  assert.equal(await page.locator(".fan .face").count(), 2);
  assert.equal(await page.locator(".actionbar").count(), 0);
  await push(page, next, null);
  assert.equal(await page.locator(".fan .face").count(), 12);
  assert.equal(await page.locator(".fan .back").count(), 0);
  await push(page, next);
  assert.equal(await page.locator(".fan .face").count(), 2);
  assert.deepEqual(
    await page.evaluate(() => window["__playgentSoundFailures"]),
    [],
  );
  assert.deepEqual(errors, []);
});

await test("six-seat table fits a narrow phone without overlapping cards, pot or controls", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  await page.setContent(html);
  await push(page);
  const issues = await page.evaluate(() => {
    const problems = window["__playgentCheckLayout"]();
    const blocks = [
      ...document.querySelectorAll(
        ".seat,.board,.pot,.caption,.actionbar,.amounts",
      ),
    ];
    for (const [i, a] of blocks.entries()) {
      const r = a.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight)
        problems.push(a.className + " clipped");
      for (const b of blocks.slice(i + 1)) {
        const s = b.getBoundingClientRect();
        if (
          s.left < r.right &&
          s.top < r.bottom &&
          s.right > r.left &&
          s.bottom > r.top
        )
          problems.push(a.className + " overlaps " + b.className);
      }
    }
    return problems;
  });
  assert.deepEqual(issues, []);
});
