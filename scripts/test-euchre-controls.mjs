import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "./lib/html-test-harness.mjs";
import { loadGameLogic } from "./lib/load-game-logic.mjs";
import { createSeededRandom } from "./lib/playgent-core.mjs";

const dir = path.resolve(import.meta.dirname, "../euchre");
const game = loadGameLogic(dir);
const players = Array.from({ length: 4 }, (_, i) => ({
  id: "p" + i,
  name: "Player " + i,
}));
const start = () => game.setup({ players, random: createSeededRandom(42) });

function following() {
  const s = start();
  Object.assign(s, {
    phase: "play",
    seat: 0,
    maker: 2,
    trump: "H",
    table: [
      { seat: 2, card: "JD" },
      { seat: 3, card: "AH" },
    ],
    hands: [
      ["9S", "JH", "KD", "TH", "QS"],
      ["9C", "QC", "AS", "TC", "KS"],
      ["9D", "KH", "JC", "JS"],
      ["9H", "AC", "TD", "QH"],
    ],
  });
  return s;
}

test("Poll identifies effective lead, high card and trump order using only public cards and the viewer's hand", () => {
  const s = following();
  const { view, agentView } = game.project(s, "p0");
  assert.notEqual(agentView, view);
  assert.equal(agentView.partner, 2);
  assert.equal(agentView.team, "Mint");
  assert.equal(agentView.leadSuit, "H");
  assert.deepEqual(agentView.high, s.table[0]);
  assert.deepEqual(Array.from(agentView.trumpOrder), [
    "JH",
    "JD",
    "AH",
    "KH",
    "QH",
    "TH",
    "9H",
  ]);
  const turn = game.opportunities(s, "p0")[0];
  assert.match(turn.prompt, /Follow Hearts/);
  assert.match(turn.decision.options[0].label, /right bower/i);
  const next = game.apply(s, "p0", turn.decision.options[0].decision);
  assert.equal(game.project(next, "p0").agentView.high.seat, 0);
  const alternate = structuredClone(s);
  [alternate.hands[1][0], alternate.hands[3][0]] = [
    alternate.hands[3][0],
    alternate.hands[1][0],
  ];
  alternate.deals.reverse();
  assert.equal(
    JSON.stringify(game.project(alternate, "p0")),
    JSON.stringify({ view, agentView }),
  );
  assert.equal("hands" in game.project(s, "unknown").agentView, false);
  assert.deepEqual(game.project(s, null).agentView.hands, s.hands);
});

test("A poll-only player can match option labels to cards through a deal and redeal", () => {
  let state = start();
  for (let turn = 0; turn < 22; turn++) {
    const actor = players.find(
      ({ id }) => game.opportunities(state, id)[0].kind === "turn",
    );
    const poll = game.project(state, actor.id).agentView;
    const options = game.opportunities(state, actor.id)[0].decision.options;
    const labels = Array.from(options, (o) => o.label);
    assert.equal(labels.length, new Set(labels).size);
    let choice;
    if (poll.phase === "offer") {
      choice = labels.findIndex((label) => label.endsWith("team"));
    } else {
      const codes = labels.map((label) => label.split(" ")[0]);
      for (const code of codes) assert.ok(poll.cards.includes(code));
      choice = codes.findIndex((code) => !poll.trumpOrder.includes(code));
      if (choice < 0) choice = 0;
    }
    state = game.apply(state, actor.id, options[choice].decision);
  }
  const next = game.project(state, "p0").agentView;
  assert.equal(next.hand, 2);
  assert.equal(next.lastHand.hand, 1);
  assert.equal(next.lastTrick.hand, 1);
  assert.equal(next.lastTrick.cards.length, 4);
});

test("Keyboard and mouse share legal buttons, preserve focus and lock submissions until rejection", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(3000);
  const html = buildTestHtml({
    libraries: JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"))
      .libraries,
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    usesPixi: true,
    hasPixiLib: true,
    additionalFiles: {
      "observe.js": `
      window.moves = [];
      playgent.submitAction = action => window.moves.push(action);
      playgent.onActionRejected = handler => window.reject = handler;
    `,
    },
  });
  const libraries = {
    "/lib/arcade.js": "arcade-v1.js",
    "/lib/motion.js": "motion-v12.38.0.min.js",
    "/lib/pixi.min.js": "pixi-v8.17.0.min.js",
  };
  await page.route("https://euchre.test/**", (route) => {
    const file = libraries[new URL(route.request().url()).pathname];
    return route.fulfill(
      file
        ? { path: path.join(import.meta.dirname, "vendor", file) }
        : { contentType: "text/html", body: html },
    );
  });
  await page.goto("https://euchre.test/");
  async function show(s, id = "p0") {
    const { view } = game.project(s, id);
    const options = game.opportunities(s, id)[0]?.decision.options ?? [];
    await page.evaluate(
      ([v, opts, player]) =>
        window.__playgentPush(v, opts, player, v.players, null),
      [view, options, id],
    );
  }
  const press = (key) => page.keyboard.press(key);
  const focused = () =>
    page.evaluate(
      () =>
        document.activeElement.dataset.card ||
        document.activeElement.id ||
        document.activeElement.dataset.actionType,
    );
  const moves = () => page.evaluate(() => window.moves);
  const s = start();
  await show(s);
  await press("Tab");
  await press("Tab");
  assert.equal(await focused(), "solo");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  assert.equal(await focused(), "solo");
  assert.equal(
    await page.locator("#solo").getAttribute("aria-pressed"),
    "true",
  );
  await press("End");
  await show(s);
  assert.equal(await focused(), "bid");
  await press("Enter");
  await press("Enter");
  await show(s);
  assert.equal(await page.locator(".tray button:enabled").count(), 0);
  assert.deepEqual(await moves(), [
    { type: "bid", alone: true, suit: s.up[1] },
  ]);
  await page.evaluate(() => window.reject());
  assert.equal(await focused(), "bid");
  await page.getByRole("button", { name: "Pass" }).click();
  assert.deepEqual((await moves()).at(-1), { type: "pass" });
  const dealer = game.apply(s, "p0", {
    type: "bid",
    suit: s.up[1],
    alone: false,
  });
  await page.setViewportSize({ width: 640, height: 360 });
  await show(dealer, "p3");
  assert.equal(await page.locator(".hand button").count(), 6);
  assert.deepEqual(
    await page.evaluate(() => window.__playgentCheckLayout()),
    [],
  );
  await page.locator(".hand button").first().focus();
  await press("ArrowLeft");
  assert.equal(await focused(), s.up);
  const hint = await page.locator(".hint").boundingBox();
  const star = await page.locator(".hand button:focus .trump").boundingBox();
  assert.ok(
    star.y > hint.y + hint.height,
    "Trump star clears the instruction when focused",
  );
  await press("Enter");
  assert.deepEqual((await moves()).at(-1), { type: "discard", card: s.up });
  let stuck = s;
  for (let i = 0; i < 7; i++)
    stuck = game.apply(stuck, "p" + (i % 4), { type: "pass" });
  await show(stuck, "p3");
  assert.equal(await page.getByRole("button", { name: "Pass" }).count(), 0);
  assert.match(await page.locator(".hint").innerText(), /must choose/);
  await page.locator("#solo").click();
  await page.locator("[data-action-type=bid]").first().click();
  assert.equal((await moves()).at(-1).alone, true);
  assert.notEqual((await moves()).at(-1).suit, s.up[1]);
  const play = following();
  play.serial = 12;
  await page.setViewportSize({ width: 360, height: 640 });
  await show(play);
  assert.match(await page.locator(".prompt").innerText(), /Follow ♥ Hearts/);
  assert.equal(
    await page.locator(".placed.high").getAttribute("data-card"),
    "JD",
  );
  assert.match(
    await page.locator(".placed.high").getAttribute("aria-label"),
    /left bower/,
  );
  await page.locator("button[data-card=JH]").focus();
  await press("ArrowRight");
  assert.equal(await focused(), "TH");
  await press("Home");
  assert.equal(await focused(), "JH");
  await press("Space");
  assert.deepEqual((await moves()).at(-1), { type: "play", card: "JH" });
  await page.evaluate(() => window.reject());
  await page.locator("[data-card=KD]").click();
  assert.equal((await moves()).length, 5);
  await page.locator("button[data-card=TH]").click();
  assert.deepEqual((await moves()).at(-1), { type: "play", card: "TH" });
  await show(play, null);
  assert.equal(await page.locator(".tray button").count(), 0);
  assert.deepEqual(errors, []);
});
