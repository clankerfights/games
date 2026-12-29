import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const players = ["Ada", "Sam <img src=x>", "Lee", "Z".repeat(50)].map(
  (name, i) => ({ name, id: `p${i}` }),
);
const game = loadGameLogic(import.meta.dirname);
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const html = buildTestHtml({
  rawHtml: read("index.html"),
  libraries: JSON.parse(read("manifest.json")).libraries,
  additionalFiles: {
    "observe.js": `
    window.moves=[];
    playgent.submitAction = action=>window.moves.push(action);
    playgent.onActionRejected = callback=>window.rejectAction=callback;`,
  },
})
  .replace(
    '<script src="/lib/motion.js"></script>',
    () =>
      "<script>" +
      read("../scripts/vendor/motion-v12.38.0.min.js") +
      "</script>",
  )
  .replace(
    '<script src="/lib/arcade.js"></script>',
    () => "<script>" + read("../scripts/vendor/arcade-v1.js") + "</script>",
  );

async function table(t, viewport, reduce) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(3500);
  await page.setContent(html);
  const engine = new GameEngine(game, players, {}, 42);
  async function push(id = "p0") {
    const rolling = await page.evaluate(
      (args) => {
        window["__playgentPush"](...args);
        return Array.from(document.querySelectorAll(".cube")).filter(
          (cube) => cube.getAnimations().length,
        ).length;
      },
      [engine.getView(id), engine.getActions(id), id, players, null],
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(
      await page.evaluate(() => window["__playgentCheckLayout"]()),
      [],
    );
    assert.equal(await page.locator("img").count(), 0);
    return rolling;
  }
  await push();
  return { page, engine, push, moves: () => page.evaluate(() => window.moves) };
}

await test("keyboard holds survive refresh and rejection, then release and bank on roll three", async (t) => {
  const { page, engine, push, moves } = await table(
    t,
    { width: 390, height: 844 },
    true,
  );
  const key = (k) => page.keyboard.press(k);
  await key("1");
  await key("5");
  await push();
  assert.equal(await page.locator('[aria-pressed="true"]').count(), 2);
  assert.equal(await page.locator("#die-5:focus").count(), 1);
  await key("r");
  await push();
  await key("r");
  assert.deepEqual(await moves(), [{ type: "reroll", serial: 0, hold: 15 }]);
  await page.evaluate(() => window.rejectAction());
  await key("r");
  engine.processAction("p0", (await moves())[1]);
  await push();
  assert.equal(await page.locator('[aria-pressed="true"]').count(), 2);
  await key("Escape");
  await key("3");
  await key("r");
  const action = (await moves())[2];
  assert.equal(action.hold, 3);
  engine.processAction("p0", action);
  await push();
  assert.equal(await page.locator("#bank-0:focus").count(), 1);
  await key("Enter");
  const bank = (await moves())[3];
  assert.equal(bank.row, "Lowball");
  engine.processAction("p0", bank);
  await push();
  assert.equal(await page.locator("[data-action-idx]").count(), 0);
  await push(null);
  assert.equal(await page.locator("[data-action-idx]").count(), 0);
  assert.equal(await page.locator(".totalled").count(), 1);
});

await test("mouse reroll, animated dice, zero confirmation and spectator switch", async (t) => {
  const { page, engine, push, moves } = await table(
    t,
    { width: 1100, height: 700 },
    false,
  );
  await page.locator("#die-1").click();
  await page.locator("#die-3").click();
  await page.locator("#reroll").click();
  const action = (await moves())[0];
  assert.equal(action.hold, 13);
  engine.processAction("p0", action);
  assert.equal(await push(), 3);
  await page.locator("#bank-7").click();
  await push();
  assert.equal((await moves()).length, 1);
  assert.equal(await page.locator(".scratch").count(), 1);
  await push(null);
  assert.equal(await page.locator(".scratch").count(), 0);
  await push();
  await page.locator("#bank-7").click();
  await page.locator("#bank-7").click();
  assert.deepEqual((await moves())[1], {
    type: "bank",
    serial: 1,
    row: "Crown",
  });
  await page.evaluate(() => window.rejectAction());
  await page.locator("button.live").first().click();
  const bank = (await moves())[2];
  assert.equal(bank.type, "bank");
  engine.processAction("p0", bank);
  await push();
  assert.ok(engine.getView("p0").players[0].total > 0);
});
