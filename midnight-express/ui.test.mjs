import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
const players = ["Jun", "Fox <b>Badge</b>", "Z".repeat(60)].map((name, i) => ({
  name,
  id: "d" + i,
}));
const html = buildTestHtml({
  rawHtml: read("index.html"),
  additionalFiles: {},
  libraries: ["arcade"],
})
  .replace(
    '<script src="/lib/arcade.js"></script>',
    () => "<script>" + read("../scripts/vendor/arcade-v1.js") + "</script>",
  )
  .replace(
    "_stateChangeCb: null,",
    "onActionRejected(cb){ window.reject = cb },_stateChangeCb:null,",
  )
  .replace("window.__lastAction = action;", "(window.sent??=[]).push(action);");

async function sandbox(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent(
    '<iframe sandbox="allow-scripts" width="370" height="825"></iframe>',
  );
  await page.locator("iframe").evaluate((node, src) => {
    node.srcdoc = src;
  }, html);
  const frame = page.frames().find((f) => f.parentFrame());
  await frame.waitForFunction(
    () => !!window.playgent && !!Reflect.get(window.playgent, "_stateChangeCb"),
  );
  return { page, frame, errors };
}

async function keyboardOrder(page, frame) {
  assert.equal(await frame.locator("#pick-Mail").isDisabled(), true);
  await frame.locator("#mode").press("Enter");
  assert.equal(await frame.locator("#pick-Mail").isEnabled(), true);
  await page.keyboard.press("Escape");
  assert.equal(await frame.locator("#pick-Mail").isDisabled(), true);
  const toSubmit = await frame.evaluate(() => {
    const buttons = [...document.querySelectorAll("button:enabled")];
    return (
      buttons.indexOf(document.querySelector(".submit")) -
      buttons.indexOf(document.activeElement)
    );
  });
  assert.ok(toSubmit > 0);
  await ["3", "w", "a", ...Array(toSubmit).fill("Tab"), "Enter"].reduce(
    (previous, key) => previous.then(() => page.keyboard.press(key)),
    Promise.resolve(),
  );
}

await test("Sandbox preserves theory through peer updates, recovers rejected clicks, supports keyboard orders and clears notes on role change", async (t) => {
  const { page, frame, errors } = await sandbox(t);
  const e = new GameEngine(game, players, {}, 42);
  const push = (id = "d0") =>
    frame.evaluate(
      (payload) => Reflect.get(window, "__playgentPush")(...payload),
      [e.getView(id), e.getActions(id), id, players, e.getResult()],
    );
  const pop = () => frame.evaluate(() => window.sent?.shift() || null);
  const submit = (id, decision) => {
    assert.equal(game.validate(e.getState(), id, decision).ok, true);
    e.processAction(id, decision);
  };
  await push();
  assert.equal(await frame.locator(".seat b").count(), 0);
  await frame.locator("#pick-Niko").click();
  await frame.locator("#pick-Key").click();
  await frame.locator("#pick-Vault").click();
  await frame.locator("#note-Niko").click();
  submit("d1", e.getTurnConfig("d1").onExpire);
  await push();
  await push();
  assert.match(await frame.locator("#note-Niko").innerText(), /★/);
  assert.match(await frame.locator(".words").innerText(), /Niko · Key · Vault/);
  await frame.locator(".submit").dblclick();
  const d = await pop();
  assert.equal(await pop(), null);
  assert.deepEqual(d, {
    type: "investigate",
    round: 1,
    suspect: "Niko",
    tool: "Key",
    car: "Vault",
  });
  await frame.evaluate(() => window.reject());
  await frame.locator(".submit").click();
  assert.deepEqual(await pop(), d);
  submit("d0", d);
  await push();
  assert.equal(await frame.locator(".submit").count(), 0);
  submit("d2", e.getTurnConfig("d2").onExpire);
  await push();
  await keyboardOrder(page, frame);
  const next = await pop();
  assert.deepEqual(next, {
    type: "investigate",
    round: 2,
    suspect: "Zola",
    tool: "Lens",
    car: "Diner",
  });
  submit("d0", next);
  await push(null);
  assert.equal(await frame.locator(".note.fact").count(), 0);
  assert.doesNotMatch(await frame.locator("#note-Niko").innerText(), /★/);
  assert.deepEqual(
    await frame.evaluate(() => Reflect.get(window, "__playgentCheckLayout")()),
    [],
  );
  await frame.locator("#log").click();
  assert.match(await frame.locator("dialog").innerText(), /of 3 correct/);
  assert.doesNotMatch(await frame.locator("dialog").innerText(), /showed you/);
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
});
