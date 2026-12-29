import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";

const Chess = loadGameLogic(import.meta.dirname);
const players = [
  { id: "white", name: "Ana" },
  { id: "black", name: "Max" },
];
function frame(s, id) {
  return [
    Chess.project(s, id).view,
    Chess.opportunities(s, id)[0]?.decision.options ?? [],
    id,
    players,
    Chess.outcome(s),
  ];
}
function play(s, uci) {
  const next = Chess.apply(s, players[s.side].id, { type: "move", uci });
  assert.notEqual(s, next);
  return next;
}
async function mount(page) {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const manifest = JSON.parse(read("./manifest.json"));
  const rawHtml = read("./index.html");
  const html = buildTestHtml({
    rawHtml,
    libraries: manifest.libraries,
    additionalFiles: {},
  });
  const files = {
    "/": html,
    "/lib/motion.js": read("../scripts/vendor/motion-v12.38.0.min.js"),
    "/lib/arcade.js": read("../scripts/vendor/arcade-v1.js"),
  };
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      status: files[path] ? 200 : 404,
      contentType: path === "/" ? "text/html" : "application/javascript",
      body: files[path] ?? "",
    });
  });
  await page.goto("http://chess.test/");
}

await test("A player can click, drag, use keys, recover after rejection and change seats", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await mount(page);
  const push = (s, id) =>
    page.evaluate((args) => window["__playgentPush"](...args), frame(s, id));
  const action = () => page.evaluate(() => window["__lastAction"]);
  const s = Chess.setup({ players });
  await push(s, "white");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "e2");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".target").count(), 0);
  await page.keyboard.press("Space");
  await push(s, "white");
  assert.equal(await page.locator(".target").count(), 2);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  assert.deepEqual(await action(), { type: "move", uci: "e2e4" });

  const first = Chess.apply(s, "white", await action());
  await push(first, "white");
  assert.equal(await page.locator(".movable").count(), 0);
  await push(first, "black");
  assert.equal(await page.locator(".tile").first().getAttribute("id"), "h1");
  await page.locator("#e7").dragTo(page.locator("#e5"));
  assert.deepEqual(await action(), { type: "move", uci: "e7e5" });
  const second = Chess.apply(first, "black", await action());
  await push(second, "white");
  await page.click("#g1");
  await page.click("#f3");
  assert.deepEqual(await action(), { type: "move", uci: "g1f3" });

  await push(second, "white");
  await page.click("#list");
  await page.waitForTimeout(430);
  await page.getByRole("button", { name: "b1 → c3" }).click();
  assert.deepEqual(await action(), { type: "move", uci: "b1c3" });
  await push(second, null);
  assert.equal(await page.locator(".movable").count(), 0);
  await page.click("#flip");
  assert.equal(await page.locator(".tile").first().getAttribute("id"), "h1");
  await page.click(".help");
  assert.equal(await page.locator("dialog[open]").count(), 1);
  await page.keyboard.press("Escape");
  assert.deepEqual(
    await page.evaluate(() => window["__playgentSoundFailures"]),
    [],
  );
  assert.deepEqual(errors, []);
});

await test("Promotion, pre-move draw claims and a mid-gesture refresh stay playable", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  await mount(page);
  const push = (s) =>
    page.evaluate(
      (args) => window["__playgentPush"](...args),
      frame(s, players[s.side].id),
    );
  const s = Chess.setup({ players });
  const promotion = {
    ...s,
    rights: "",
    board: ("....K..." + ".".repeat(40) + "P..............k").split(""),
  };
  await push(promotion);
  await page.click("#a7");
  await page.click("#a8");
  assert.equal(await page.locator("#choices button").count(), 4);
  await push(promotion);
  await page.getByRole("button", { name: "Knight" }).click();
  assert.deepEqual(await page.evaluate(() => window["__lastAction"]), {
    type: "move",
    uci: "a7a8n",
  });
  const before = "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1"
    .split(" ")
    .reduce(play, s);
  await push(before);
  await page.click("#claim");
  await page
    .getByRole("button", { name: /Threefold repetition with f6g8/ })
    .click();
  assert.deepEqual(await page.evaluate(() => window["__lastAction"]), {
    type: "claim",
  });
  const after = Chess.apply(before, "black", { type: "claim" });
  await push(after);
  assert.equal(await page.locator("#status").innerText(), "Draw");
  assert.equal(await page.locator(".movable").count(), 0);
});
