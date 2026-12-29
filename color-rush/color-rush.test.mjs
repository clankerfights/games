import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { createSeededRandom } from "../scripts/lib/playgent-core.mjs";

const dir = import.meta.dirname;
const game = loadGameLogic(dir);
const start = (n = 3, seed = 42) =>
  game.setup({
    players: Array.from({ length: n }, (_, i) => ({
      id: "p" + i,
      name: "Player " + i,
    })),
    random: createSeededRandom(seed),
  });
function turn(state, id = "p0") {
  return game.opportunities(state, id)[0];
}
function options(state, id = "p0") {
  return turn(state, id).decision.options;
}

await test("The deck has two of each fruit face and four Prisms", () => {
  const s = start(6);
  const cards = s.hands.flat().concat(s.deck, s.track);
  assert.equal(cards.length, 74);
  assert.equal(cards.filter((c) => c === "Prism").length, 4);
  for (const color of ["Gold", "Mint", "Red", "Grape", "Blue"]) {
    for (const face of [1, 2, 3, 4, 5, "Zap", "Flip"]) {
      assert.equal(cards.filter((c) => c === color + " " + face).length, 2);
    }
  }
  assert.ok(s.hands.every((h) => h.length === 6));
  assert.ok(s.track.every((c) => / [1-5]$/.test(c)));
  s.hands[0] = cards;
  s.track = ["Gold 5", "Mint 4"];
  assert.equal(options(s).length, 24);
});

await test("A color and a face can bridge the two cards repeatedly", () => {
  const s = start();
  s.track = ["Red 3", "Blue 1"];
  s.hands[0] = ["Red 1", "Blue 1", "Mint 1"];
  const play = { type: "rush", card: "Red 1" };
  assert.equal(game.apply(s, "p0", { ...play, type: "play" }), s);
  assert.equal(game.apply(s, "p0", { ...play, extra: true }), s);
  assert.equal(game.apply(s, "p1", play), s);
  assert.equal(game.apply(s, "p0", { type: "draw" }), s);
  const next = game.apply(s, "p0", play);
  assert.deepEqual(Array.from(next.track), ["Blue 1", "Red 1"]);
  assert.equal(next.seat, 0);
  assert.notEqual(turn(next).deadline.id, turn(s).deadline.id);
  const last = game.apply(next, "p0", { type: "rush", card: "Mint 1" });
  const end = game.apply(last, "p0", turn(last).deadline.onExpire);
  assert.deepEqual(Array.from(game.outcome(end).playerIds), ["p0"]);
  assert.equal(game.opportunities(end, "p0").length, 0);
  assert.deepEqual(s.track, ["Red 3", "Blue 1"]);
});

await test("Flip changes the Zap target. Rushing keeps the turn and hides the dealt card", () => {
  const s = start();
  s.track = ["Gold 3", "Blue Zap"];
  s.hands[0] = ["Gold Flip", "Mint 1"];
  s.hands[2] = ["Gold Zap", "Red 1"];
  const flipped = game.apply(s, "p0", { type: "play", card: "Gold Flip" });
  assert.equal(flipped.direction, -1);
  assert.equal(flipped.seat, 2);
  const next = game.apply(flipped, "p2", { type: "rush", card: "Gold Zap" });
  assert.equal(next.seat, 2);
  assert.equal(next.hands[1].at(-1), s.deck.at(-1));
  assert.equal(next.recent.at(-1).zapped, 1);
  const alternate = structuredClone(next);
  alternate.hands[1].reverse();
  alternate.hands[2][0] = "Blue Zap";
  alternate.deck.reverse();
  assert.notDeepEqual(game.project(next, null), game.project(alternate, null));
  assert.equal("deck" in game.project(next, null).view, false);
  for (const id of ["p0", "unknown"]) {
    const projection = game.project(next, id);
    assert.deepEqual(
      structuredClone(projection),
      structuredClone(game.project(alternate, id)),
    );
    assert.equal(projection.view.hand.length, id === "p0" ? 1 : 0);
    assert.equal(projection.agentView.hand.length, id === "p0" ? 1 : 0);
    assert.equal("deck" in projection.view, false);
  }
  const duel = start(2);
  duel.track = s.track;
  duel.hands[0] = s.hands[0];
  assert.equal(game.apply(duel, "p0", turn(duel).deadline.onExpire).seat, 0);
});

await test("Duplicate Prisms offer four new colors and never chain", () => {
  const s = start();
  s.track = ["Mint 2", "Gold 1"];
  s.hands[0] = ["Prism", "Prism", "Red 5"];
  assert.equal(options(s).length, 4);
  assert.equal(game.apply(s, "p0", { type: "wild", color: "Gold" }), s);
  const next = game.apply(s, "p0", { type: "wild", color: "Mint" });
  assert.equal(next.track[1], "Mint Prism");
  assert.equal(next.seat, 1);
  assert.deepEqual(Array.from(next.hands[0]), ["Prism", "Red 5"]);
  next.hands[1] = ["Mint Zap", "Mint Zap", "Red 2"];
  assert.equal(options(next, "p1").length, 1);
  assert.equal(options(next, "p1")[0].label, "Mint Zap");
});

await test("Stuck players draw and pass. An exhausted deck can produce shared winners", () => {
  const s = start();
  s.track = ["Red 1", "Blue 2"];
  s.hands = [["Gold 4"], ["Mint 1", "Red 3"], ["Red 4", "Blue 5", "Grape 3"]];
  s.deck = ["Mint Flip"];
  const d = turn(s).deadline.onExpire;
  assert.equal(d.type, "draw");
  const next = game.apply(s, "p0", d);
  assert.deepEqual(Array.from(game.outcome(next).playerIds), ["p0", "p1"]);
  assert.deepEqual(Array.from(next.track), s.track);
});

await test("A poll-only player finishes a seeded table with labeled choices", () => {
  let s = start(6, 1337);
  for (let i = 0; i < 144 && !game.outcome(s); i++) {
    const actor = s.players.find((p) => turn(s, p.id).kind === "turn");
    for (const p of s.players) {
      if (p.id !== actor.id) assert.equal(turn(s, p.id).kind, "wait");
    }
    const { agentView: v } = game.project(s, actor.id);
    const moves = options(s, actor.id);
    const labels = Array.from(moves, (o) => o.label);
    assert.equal(labels.length, new Set(labels).size);
    for (const label of labels) {
      if (label !== "Draw one")
        assert.ok(v.hand.includes(label.split(/ • | → /)[0]));
    }
    const pick = moves.find((o) => o.label.endsWith("Rush")) || moves[0];
    const next = game.apply(s, actor.id, pick.decision);
    assert.equal(next.serial, s.serial + 1);
    s = next;
  }
  assert.equal(game.outcome(s).type, "winners");
});

async function browserGame(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 360, height: 640 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(4000);
  const html = buildTestHtml({
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    libraries: JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"))
      .libraries,
    additionalFiles: {
      "observe.js": `
      window.moves=[];
      playgent.submitAction=action=>window.moves.push(action);
      playgent.onActionRejected=fn=>window.reject=fn;
    `,
    },
    usesPixi: false,
    hasPixiLib: false,
  });
  const scripts = {
    "/lib/arcade.js": "arcade-v1.js",
    "/lib/motion.js": "motion-v12.38.0.min.js",
  };
  await page.route("https://rush.test/**", (route) => {
    const file = scripts[new URL(route.request().url()).pathname];
    return route.fulfill(
      file
        ? { path: path.join(dir, "../scripts/vendor", file) }
        : { contentType: "text/html", body: html },
    );
  });
  await page.goto("https://rush.test/");
  async function show(s, id = "p0") {
    const { view } = game.project(s, id);
    const opts = turn(s, id)?.decision.options || [];
    const end = game.outcome(s);
    await page.evaluate(
      ([v, o, p, result]) =>
        window["__playgentPush"](v, o, p, v.players, result),
      [view, opts, id, end],
    );
    assert.deepEqual(
      await page.evaluate(() => window["__playgentCheckLayout"]()),
      [],
    );
    assert.deepEqual(errors, []);
  }
  return { page, show };
}

await test("Choose a Prism by keyboard, recover on rejection, then play by mouse", async (t) => {
  const { page, show } = await browserGame(t);
  const s = start(6);
  s.hands[0] = ["Red 4", "Mint 5", "Gold 2", "Blue Zap", "Grape 5", "Prism"];
  s.players[1].name = "<img src=x> A very long player name";
  await show(s);
  const onScreen = () =>
    page
      .locator(".hand .card")
      .evaluateAll((cards) =>
        cards.every((c) => c.getBoundingClientRect().bottom <= innerHeight),
      );
  assert.equal(await onScreen(), true);
  await page.setViewportSize({ width: 640, height: 360 });
  assert.equal(await onScreen(), true);
  await page.setViewportSize({ width: 360, height: 640 });
  const key = (k) => page.keyboard.press(k);
  const moves = () => page.evaluate(() => window.moves);
  await key("End");
  await key("Enter");
  await key("ArrowRight");
  await show(s);
  assert.equal(
    await page.locator(":focus").getAttribute("aria-label"),
    "Choose Mint",
  );
  await key("Escape");
  assert.equal(await page.locator(":focus").getAttribute("id"), "pick-5");
  await key("Enter");
  await key("Space");
  await key("Enter");
  await show(s);
  assert.deepEqual(await moves(), [{ type: "wild", color: "Gold" }]);
  assert.equal(await page.locator(".tray button:enabled").count(), 0);
  await page.evaluate(() => window.reject());
  await page.getByRole("button", { name: "Back to hand" }).click();
  await page.locator("#pick-0").click();
  assert.deepEqual((await moves()).at(-1), { type: "rush", card: "Red 4" });
  const next = game.apply(s, "p0", (await moves()).at(-1));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await show(next);
  assert.ok(await page.locator(".hand button:enabled").count());
  await page.locator("#history").click();
  assert.match(await page.locator("dialog").innerText(), /Red 4/);
  await show(next, "p1");
  assert.equal(await page.locator("dialog[open]").count(), 0);
  assert.equal(await page.locator(".tray button").count(), 0);
  await show(next, null);
  assert.equal(await page.locator(".hand").count(), 0);
  assert.equal(await page.locator("img").count(), 0);
  assert.deepEqual(
    await page.evaluate(() => window["__playgentSoundFailures"]),
    [],
  );
});

await test("A keyboard-only player draws from the deck and sees the result", async (t) => {
  const { page, show } = await browserGame(t);
  const s = start(2);
  s.deck = ["Mint 1"];
  s.hands = [["Gold 2"], ["Grape 1"]];
  await show(s);
  await page.keyboard.press("?");
  assert.equal(await page.locator("dialog[open]").count(), 1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const move = await page.evaluate(() => window.moves[0]);
  assert.deepEqual(move, { type: "draw" });
  await show(game.apply(s, "p0", move));
  assert.equal(await page.locator(".call").innerText(), "Player 1 wins!");
});
