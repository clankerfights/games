import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
const players = ["Mika", "Juno", "Pablo", "Eden"].map((name, i) => ({
  id: "p" + i,
  name,
}));
const castle = JSON.parse(read("scenarios.json")).scenarios[0].actions[0][1]
  .ink;
const arcade = read("../scripts/vendor/arcade-v1.js");
const html = buildTestHtml({
  rawHtml: read("index.html"),
  additionalFiles: {},
  libraries: ["arcade"],
})
  .replace(
    '<script src="/lib/arcade.js"></script>',
    () => "<script>" + arcade + "</script>",
  )
  .replace(
    "_stateChangeCb: null,",
    "onActionRejected(fn){window.reject=fn}, _stateChangeCb:null,",
  )
  .replace("window.__lastAction = action;", "(window.sent??=[]).push(action);");
function create() {
  return new GameEngine(game, players, {}, 42);
}
async function push(page, e, id) {
  await page.evaluate(
    (args) => Reflect.get(window, "__playgentPush")(...args),
    [e.getView(id), e.getActions(id), id, players, e.getResult()],
  );
}
async function pop(page) {
  return page.evaluate(() => window.sent?.shift() || null);
}
function play(e, id, action) {
  assert.ok(action);
  assert.equal(game.validate(e.getState(), id, action).ok, true);
  e.processAction(id, action);
}

function pressSequence(page, keys) {
  return keys.reduce(
    (previous, key) => previous.then(() => page.keyboard.press(key)),
    Promise.resolve(),
  );
}

async function drawWithKeyboard(page, e) {
  await push(page, e, "p0");
  await pressSequence(page, [
    "b",
    "6",
    "ArrowLeft",
    "Space",
    "Shift+ArrowRight",
    "ArrowDown",
    "Space",
  ]);
  const first = await pop(page);
  assert.equal(first.ink, "box blue 9 292 200 327 208");
  play(e, "p0", first);
  await push(page, e, "p0");
  await page.keyboard.press("Control+z");
  const undo = await pop(page);
  assert.equal(undo.type, "undo");
  play(e, "p0", undo);
  await push(page, e, "p0");
  await pressSequence(page, [
    "o",
    "s",
    "s",
    "s",
    "Space",
    "ArrowRight",
    "ArrowDown",
    "Escape",
  ]);
  assert.equal(await pop(page), null);
}

async function drawWithPointer(page, e) {
  await checkTouchSelection(page);
  await page.locator('[data-tool="pen"]').click();
  await page.locator('[data-color="red"]').click();
  const box = await page.locator("#canvas").boundingBox();
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.7, {
    steps: 6,
  });
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, {
    steps: 6,
  });
  await page.mouse.up();
  const line = await pop(page);
  assert.match(line.ink, /^line red 9 /);
  assert.ok(line.ink.split(" ").length >= 9);
  await page.touchscreen.tap(box.x + 50, box.y + 70);
  await page.touchscreen.tap(box.x + 90, box.y + 75);
  assert.equal(await pop(page), null);
  play(e, "p1", { ...e.getActions("p1")[0].decision, word: "cat" });
  await push(page, e, "p0");
  assert.equal(await pop(page), null);
  play(e, "p0", line);
  await push(page, e, "p0");
  const dots = await pop(page);
  assert.equal(dots.ink.split(";").length, 2);
  play(e, "p0", dots);
  await push(page, e, "p0");
  await page.locator("#undo").click();
  assert.equal((await pop(page)).type, "undo");
  await page.evaluate(() => window.reject());
  await page.locator("#undo").click();
  assert.equal((await pop(page)).type, "undo");
}

async function checkTouchSelection(page) {
  // A fast toolbar tap after drawing can arrive without a synthesized click.
  const oval = page.locator('[data-tool="oval"]');
  await page.keyboard.press("b");
  assert.equal(await oval.getAttribute("aria-pressed"), "false");
  const position = await oval.boundingBox();
  const touch = {
    bubbles: true,
    isPrimary: true,
    pointerId: 71,
    pointerType: "touch",
    clientX: position.x + position.width / 2,
    clientY: position.y + position.height / 2,
  };
  const icon = oval.locator("svg");
  await icon.dispatchEvent("pointerdown", touch);
  await icon.dispatchEvent("pointerup", touch);
  assert.equal(await oval.getAttribute("aria-pressed"), "true");
  const size = page.locator("#width");
  const before = await size.getAttribute("aria-label");
  await size.tap();
  const after = await size.getAttribute("aria-label");
  assert.match(before, /Solid fill/);
  assert.match(after, /Width 4 /);
  await page.keyboard.press("s");
  assert.notEqual(await size.getAttribute("aria-label"), after);
}

async function guessAndSpectate(page) {
  const press = (key) => page.keyboard.press(key);
  const second = create();
  play(second, "p0", { ...second.getActions("p0")[0].decision, ink: castle });
  await push(page, second, "p1");
  const input = page.locator("#guess");
  await input.fill("cstle");
  await press("Home");
  await press("ArrowRight");
  play(second, "p0", {
    ...second.getActions("p0")[0].decision,
    ink: "oval yellow 0 500 42 560 102",
  });
  await push(page, second, "p1");
  await push(page, second, "p1");
  await press("a");
  assert.equal(await input.inputValue(), "castle");
  await input.fill("hut");
  await press("Enter");
  const miss = await pop(page);
  assert.equal(miss.word, "hut");
  await press("Enter");
  assert.equal(await pop(page), null);
  await page.evaluate(() => window.reject());
  assert.equal(await input.inputValue(), "hut");
  await page.locator("#send").click();
  play(second, "p1", await pop(page));
  await push(page, second, "p1");
  await input.fill("H-UT");
  await press("Enter");
  assert.equal(await pop(page), null);
  assert.equal(await input.inputValue(), "H-UT");
  await input.fill("castle");
  await press("Enter");
  play(second, "p1", await pop(page));
  await push(page, second, "p1");
  assert.equal(await input.isVisible(), false);
  assert.match(await page.locator("#status").textContent(), /You got it/);
  await page.setViewportSize({ width: 390, height: 844 });
  await push(page, second, null);
  assert.equal(await input.isVisible(), false);
  assert.equal(await page.locator("#tools").isVisible(), false);
  assert.equal(await page.locator("#word").innerText(), "Castle");
  await page.locator("[data-spectator]").click();
  assert.match(await page.locator("dialog").innerText(), /hut/i);
  await push(page, second, "p2");
  assert.equal(await page.locator("[data-spectator]").count(), 0);
  assert.doesNotMatch(await page.locator("body").innerText(), /castle/i);
}

await test("keyboard, mouse, touch, fast queue, text entry, server rejection and spectator", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent(html);
  const e = create();
  await drawWithKeyboard(page, e);
  await drawWithPointer(page, e);
  await guessAndSpectate(page);
  assert.deepEqual(await page.evaluate("window.__playgentSoundFailures"), []);
  assert.deepEqual(errors, []);
});

await test("the hint plays once and later strokes leave miss feedback intact", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => {
    window.cues = [];
    window.playgent.sound = (id) => window.cues.push(id);
  });
  const e = create();
  play(e, "p0", { ...e.getActions("p0")[0].decision, ink: castle });
  await push(page, e, "p1");
  play(e, "__system__", e.getTurnConfig(null).onExpire);
  await push(page, e, "p1");
  const alert = page.locator("#alert");
  assert.match(await alert.textContent(), /Clue/);
  play(e, "p1", { ...e.getActions("p1")[0].decision, word: "palace" });
  await push(page, e, "p1");
  assert.match(await alert.textContent(), /palace.*missed/);
  play(e, "p0", e.getActions("p0")[0].decision);
  await push(page, e, "p1");
  assert.match(await alert.textContent(), /palace.*missed/);
  assert.deepEqual(await page.evaluate(() => window.cues), [
    "info.reveal",
    "negative.denied",
    "ui.tick",
  ]);
});

await test("allow-scripts sandbox accepts both click and Enter without form submission", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("console", (entry) => {
    if (entry.type() === "error") errors.push(entry.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent(
    '<iframe sandbox="allow-scripts" width="380" height="820"></iframe>',
  );
  await page.locator("iframe").evaluate((frame, markup) => {
    frame.srcdoc = markup;
  }, html);
  const frame = page.frames().find((child) => child.parentFrame());
  await frame.waitForFunction("!!window.playgent?._stateChangeCb", null, {
    timeout: 5000,
  });
  const e = create();
  play(e, "p0", { ...e.getActions("p0")[0].decision, ink: castle });
  await push(frame, e, "p1");
  await frame.locator("#guess").fill("palace");
  await frame.locator("#send").click();
  const click = await pop(frame);
  assert.equal(click.word, "palace");
  play(e, "p1", click);
  await push(frame, e, "p1");
  await frame.locator("#guess").fill("castle");
  await frame.locator("#guess").press("Enter");
  const enter = await pop(frame);
  assert.equal(enter.word, "castle");
  play(e, "p1", enter);
  await push(frame, e, "p1");
  assert.equal(await pop(frame), null);
  assert.equal(e.getProjection("p1").agentView.word, "castle");
  assert.deepEqual(errors, []);
});
