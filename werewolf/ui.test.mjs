import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const source = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const game = loadGameLogic(fileURLToPath(new URL(".", import.meta.url)));
const markup = buildTestHtml({
  rawHtml: source("index.html"),
  additionalFiles: {},
  libraries: ["arcade", "motion"],
}).replace(
  /<script src="\/lib\/(arcade|motion)\.js"><\/script>/g,
  (_, name) => {
    const file = name === "arcade" ? "arcade-v1.js" : "motion-v12.38.0.min.js";
    return "<script>" + source("../scripts/vendor/" + file) + "</script>";
  },
);
function start() {
  const players = Array.from({ length: 10 }, (_, i) => ({
    name: i === 1 ? "<b>Another long player name</b>" : "Seat " + (i + 1),
    id: "user-" + i,
  }));
  return game.setup({ players, random: createSeededRandom(42) });
}
function options(s, id) {
  return game.opportunities(s, id)[0]?.decision.options ?? [];
}
async function push(frame, s, id) {
  const { view } = game.project(s, id);
  await frame.evaluate(
    (args) => window["__playgentPush"](...args),
    [view, options(s, id), id, view.players, null],
  );
  assert.deepEqual(
    await frame.evaluate(() => window["__playgentCheckLayout"]()),
    [],
  );
}
async function fixture(t, mobile) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.setContent(
    '<iframe style="position:fixed;inset:0;width:100%;height:100%;border:none" sandbox="allow-scripts"></iframe>',
  );
  await page.locator("iframe").evaluate((el, src) => {
    el.srcdoc = src;
  }, markup);
  const frame = page.frames()[1];
  await frame.waitForFunction(() => !!window.playgent?.["_stateChangeCb"]);
  t.after(() => assert.deepEqual(errors, []));
  return { frame, page };
}

await test("mouse hunt keeps selection and pack draft after a sibling hunt, then switches to spectator safely", async (t) => {
  const { frame } = await fixture(t, true);
  let s = start();
  const [wolf, other] = s.players.filter((p) => p.role === "Wolf");
  await push(frame, s, wolf.id);
  const door = frame.locator("button.house").first();
  await door.click();
  const input = frame.locator("#note");
  await input.fill("Follow the leader");
  const d = {
    ...options(s, other.id)[0].decision,
    note: "<img src=x> & friends",
  };
  s = game.apply(s, other.id, d);
  await push(frame, s, wolf.id);
  assert.equal(await input.inputValue(), "Follow the leader");
  assert.equal(await door.getAttribute("aria-pressed"), "true");
  assert.equal(await frame.locator("img").count(), 0);
  await frame.locator("#confirm").click();
  const decision = await frame.evaluate(() => window["__lastAction"]);
  assert.equal(decision.note, "Follow the leader");
  assert.ok(game.validate(s, wolf.id, decision).ok);
  s = game.apply(s, wolf.id, decision);
  await push(frame, s, wolf.id);
  assert.equal(await frame.locator("button.house").count(), 0);
  await push(frame, s, null);
  assert.ok(
    !(await frame.locator("body").innerText()).includes("Follow the leader"),
  );
  assert.equal(await frame.locator(".house.known").count(), 10);
  await frame.locator("#letters").click();
  assert.match(await frame.locator("dialog").innerText(), /Follow the leader/);
  assert.equal(await frame.locator("img").count(), 0);
  await push(frame, s, s.players.find((p) => p.role === "Villager").id);
  assert.equal(await frame.locator("#letters").count(), 0);
  assert.equal(await frame.locator(".house.known").count(), 1);
  assert.deepEqual(
    await frame.evaluate(() => window["__playgentSoundFailures"]),
    [],
  );
});

await test("keyboard alone opens help, cancels, inspects, speaks and votes", async (t) => {
  const { frame, page } = await fixture(t, false);
  const key = (k) => page.keyboard.press(k);
  let s = start();
  const { id } = s.players.find((p) => p.role === "Seer");
  await push(frame, s, id);
  await key("Tab");
  await key("Tab");
  await key("Enter");
  assert.ok(await frame.locator("dialog").isVisible());
  await key("Escape");
  await key("Tab");
  await key("Enter");
  await key("Escape");
  assert.ok(await frame.locator("#confirm").isDisabled());
  await key("ArrowRight");
  await key("Enter");
  await key("Enter");
  const choice = await frame.evaluate(() => window["__lastAction"]);
  assert.equal(choice.type, "inspect");
  assert.equal(choice.target, options(s, id)[1].decision.target);
  s = game.apply(s, id, choice);
  for (const p of s.players.filter((player) => player.id !== id)) {
    const choices = options(s, p.id);
    const d = choices.find(
      (o) => o.decision.target !== s.players.find((q) => q.id === id).seat,
    ).decision;
    s = game.apply(s, p.id, d);
  }
  await push(frame, s, id);
  await page.keyboard.type("Explain your story");
  await key("Enter");
  const speech = await frame.evaluate(() => window["__lastAction"]);
  assert.equal(speech.text, "Explain your story");
  s = game.apply(s, id, speech);
  for (const p of s.players.filter(
    (player) => player.alive && player.id !== id,
  )) {
    s = game.apply(s, p.id, options(s, p.id)[0].decision);
  }
  await push(frame, s, id);
  await key("Enter");
  await key("Enter");
  const vote = await frame.evaluate(() => window["__lastAction"]);
  assert.equal(vote.type, "vote");
  assert.ok(game.validate(s, id, vote).ok);
  assert.deepEqual(
    await frame.evaluate(() => window["__playgentSoundFailures"]),
    [],
  );
});
