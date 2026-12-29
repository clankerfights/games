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
const start = (count = 4, seed = 42) =>
  game.setup({
    players: Array.from({ length: count }, (_, i) => ({
      id: "p" + i,
      name: "Player " + i,
    })),
    random: createSeededRandom(seed),
  });
const ask = (rank, target = 1) => ({ type: "ask", rank, target });
const plain = (value) => JSON.parse(JSON.stringify(value));
const turnOf = (state, id = "p0") => game.opportunities(state, id)[0];

await test("The opening deal books complete ranks and the final book can produce joint winners", () => {
  const s = game.setup({
    players: start(3).players,
    random: { shuffle: (cards) => cards },
  });
  assert.deepEqual(plain(s.books[0]), ["A"]);
  assert.deepEqual(plain(turnOf(s).decision.options.map((o) => o.label)), [
    "2",
  ]);
  s.books = [
    ["A", "2", "3", "4"],
    ["5", "6", "7", "8", "9"],
    ["10", "J", "Q"],
  ];
  s.hands = [["KS", "KH"], ["KC", "KD"], []];
  s.pond = [];
  const next = game.apply(s, "p0", ask("K"));
  assert.equal(next.phase, "over");
  assert.deepEqual(plain(game.outcome(next).playerIds), ["p0", "p1"]);
  assert.equal(game.apply(next, "p0", ask("K")), next);
});

await test("Take every matching card, book automatically, refill both empty hands and retain the turn", () => {
  const s = start(2);
  Object.assign(s, {
    hands: [["10S"], ["10H", "10C", "10D"]],
    pond: ["KC", "8H"],
    known: [[], ["10"]],
  });
  const before = JSON.stringify(s);
  const next = game.apply(s, "p0", ask("10"));
  assert.equal(JSON.stringify(s), before);
  assert.equal(next.seat, 0);
  assert.equal(next.recent[0].taken, 3);
  assert.deepEqual(plain(next.books), [["10"], []]);
  assert.deepEqual(plain(next.hands), [["8H"], ["KC"]]);
  assert.deepEqual(plain(next.known), [[], []]);
  assert.deepEqual(plain(next.recent[0].refills), [0, 1]);
  assert.equal(game.project(next, "p1").agentView.draw, "KC");
  assert.equal(game.project(next, "p0").view.draw, "8H");
  assert.equal(game.project(next, null).view.draw, null);
});

await test("A lucky fish keeps the turn, an unrelated book passes, and only the drawer and observers see a blind draw", () => {
  const s = start(3);
  s.hands = [
    ["AS", "2S", "2H", "2C"],
    ["3C", "4S"],
    ["4D", "7H"],
  ];
  const fish = (card) => game.apply({ ...s, pond: [card] }, "p0", ask("A"));
  const lucky = fish("AC");
  assert.equal(lucky.seat, 0);
  assert.equal(lucky.recent[0].fish, "match");
  const other = fish("2D");
  assert.equal(other.seat, 1);
  assert.deepEqual(plain(other.books[0]), ["2"]);
  assert.deepEqual(plain(other.known[0]), ["A"]);
  const a = fish("JD"),
    b = fish("QH");
  assert.equal(game.project(a, "p0").agentView.draw, "JD");
  assert.match(game.project(a, null).view.spectator.rows[0][1], /Drew JD/);
  for (const viewer of ["p1", "p2", "unknown"]) {
    assert.deepEqual(game.project(a, viewer), game.project(b, viewer));
    assert.doesNotMatch(JSON.stringify(game.project(a, viewer)), /JD|QH|hands/);
    assert.deepEqual(
      game.opportunities(a, viewer),
      game.opportunities(b, viewer),
    );
  }
  assert.equal(turnOf(s, "p1").kind, "wait");
  assert.equal(game.opportunities(s, null).length, 0);
});

await test("Reject illegal asks and skip empty seats when the pond runs dry", () => {
  const s = start(4);
  s.hands = [["AS", "AC"], [], ["2H", "2S"], ["AD", "AH", "2D", "2C"]];
  s.pond = [];
  for (const d of [
    null,
    ask("A", 0),
    ask("A", 1),
    ask("K", 3),
    ask("A", "2"),
    ask("A", 5),
    { ...ask("A", 2), spoof: true },
  ]) {
    assert.equal(game.validate(s, "p0", d).ok, false);
    assert.equal(game.apply(s, "p0", d), s);
  }
  assert.equal(game.apply(s, "p2", ask("2", 3)), s);
  const next = game.apply(s, "p0", ask("A", 2));
  assert.equal(next.seat, 2);
  assert.equal(next.recent[0].fish, "empty");
  assert.deepEqual(
    plain(turnOf(next, "p2").decision.options[0].schema.fields.target.values),
    [0, 3],
  );
  const book = game.apply(next, "p2", ask("2", 3));
  assert.equal(book.seat, 3);
  assert.deepEqual(plain(book.books[2]), ["2"]);
  assert.ok(!turnOf(book, "p3").decision.options[0].schema);
});

await test("Finish by poll and by deadlines for every seat count, replay exactly and conserve all 52 cards", () => {
  for (const n of [2, 3, 4, 5, 6]) {
    for (const timed of [true, false]) {
      let s = start(n, 1337);
      const actions = [];
      assert.equal(s.pond.length, 52 - n * (n <= 3 ? 7 : 5));
      while (!game.outcome(s) && actions.length < 250) {
        const actor = s.players.find((p) => turnOf(s, p.id).kind === "turn").id;
        const turn = turnOf(s, actor);
        const poll = game.project(s, actor).agentView;
        const options = turn.decision.options;
        assert.equal(
          options.length,
          new Set(poll.cards.map((c) => c.slice(0, -1))).size,
        );
        assert.ok(options.length <= 13);
        assert.ok(poll.recent.length <= 10);
        assert.ok(game.validate(s, actor, turn.deadline.onExpire).ok);
        const option =
          options.find((o) =>
            poll.seats.some(
              (p, i) => i !== poll.me && p.known.includes(o.label),
            ),
          ) ?? options[0];
        const certain = option.schema?.fields.target.values.find((i) =>
          poll.seats[i].known.includes(option.label),
        );
        const decision = timed
          ? turn.deadline.onExpire
          : ask(option.label, certain ?? option.decision.target);
        assert.ok(game.validate(s, actor, decision).ok);
        s = game.apply(s, actor, decision);
        actions.push([actor, decision]);
        const booked = s.books
          .flat()
          .flatMap((r) => ["S", "H", "D", "C"].map((u) => r + u));
        const all = [...s.pond, ...s.hands.flat(), ...booked];
        assert.equal(all.length, 52);
        assert.equal(new Set(all).size, 52);
        s.known.forEach((known, i) =>
          known.forEach((rank) =>
            assert.ok(s.hands[i].some((c) => c.slice(0, -1) === rank)),
          ),
        );
      }
      assert.equal(s.books.flat().length, 13);
      const result = game.outcome(s);
      const high = Math.max(...s.books.map((hand) => hand.length));
      assert.deepEqual(
        result.playerIds,
        s.players.filter((_, i) => s.books[i].length === high).map((p) => p.id),
      );
      assert.equal(game.opportunities(s, "p0").length, 0);
      const replay = actions.reduce(
        (state, [id, d]) => game.apply(state, id, d),
        start(n, 1337),
      );
      assert.deepEqual(replay, s);
    }
  }
});

async function openTable(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 360, height: 740 },
  });
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const html = buildTestHtml({
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    libraries: JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"))
      .libraries,
    additionalFiles: {
      "observe.js": `
      window.asks=[];
      playgent.submitAction=move=>window.asks.push(move);
      playgent.onActionRejected=fn=>window.reject=fn;
    `,
    },
  });
  const libraries = {
    "/lib/motion.js": "motion-v12.38.0.min.js",
    "/lib/arcade.js": "arcade-v1.js",
  };
  await page.route("https://fish.test/**", (route) => {
    const file = libraries[new URL(route.request().url()).pathname];
    return route.fulfill(
      file
        ? { path: path.join(dir, "../scripts/vendor", file) }
        : { contentType: "text/html", body: html },
    );
  });
  await page.goto("https://fish.test/");
  async function show(s, id = "p0") {
    const { view } = game.project(s, id);
    const options = turnOf(s, id)?.decision.options ?? [];
    await page.evaluate(
      ([v, opts, me]) => window["__playgentPush"](v, opts, me, v.players, null),
      [view, options, id],
    );
  }
  return { page, show, errors };
}

await test("Keyboard and mouse submit the same ask, preserve drafts, recover rejection and clear private cards on seat change", async (t) => {
  const { page, show, errors } = await openTable(t);
  const s = start(6);
  s.players[1].name = "Long <b>untrusted</b> name";
  const moves = () => page.evaluate(() => window.asks);
  const press = (key) => page.keyboard.press(key);
  await show(s);
  await press("Tab");
  await press("ArrowDown");
  await press("End");
  await press("Enter");
  await show(s);
  assert.equal(await page.locator("button.card[aria-pressed=true]").count(), 1);
  await press("Escape");
  assert.equal(await page.locator("button.card[aria-pressed=true]").count(), 0);
  await press("ArrowDown");
  await press("End");
  await press("Space");
  await press("ArrowRight");
  await press("Enter");
  await show(s);
  const rank = turnOf(s).decision.options.at(-1).decision.rank;
  assert.deepEqual(await moves(), [ask(rank, 2)]);
  assert.equal(await page.locator("button.card:enabled").count(), 0);
  await page.evaluate(() => window.reject());
  await page.locator("#seat-2").click();
  await page.locator("button.card").last().click();
  assert.deepEqual(await moves(), [ask(rank, 2), ask(rank, 2)]);
  await show(s, null);
  assert.equal(await page.locator(".card").count(), 0);
  await page.locator("#log").click();
  assert.equal(await page.locator("dialog[open] .player").count(), 6);
  assert.equal(await page.locator("dialog .player b b").count(), 0);
  await press("Escape");
  await show(s, "p2");
  assert.equal(await page.locator("button.card").count(), 0);
  assert.ok((await page.locator(".card").count()) > 0);
  const pair = start(2);
  await show(pair);
  await page.locator("button.card").first().click();
  assert.deepEqual(
    (await moves()).at(-1),
    plain(turnOf(pair).decision.options[0].decision),
  );
  assert.deepEqual(
    await page.evaluate(() => window["__playgentCheckLayout"]()),
    [],
  );
  assert.deepEqual(
    await page.evaluate(() => window["__playgentSoundFailures"]),
    [],
  );
  assert.deepEqual(errors, []);
});

await test("All thirteen rank choices fit a narrow phone with six players", async (t) => {
  const { page, show } = await openTable(t);
  const s = start(6);
  s.hands[0] = "A 2 3 4 5 6 7 8 9 10 J Q K"
    .split(" ")
    .map((rank) => rank + "C");
  await page.setViewportSize({ width: 320, height: 568 });
  await show(s);
  const cards = await page
    .locator("button.card")
    .evaluateAll((list) =>
      list.map((el) => el.getBoundingClientRect().toJSON()),
    );
  assert.equal(cards.length, 13);
  for (const box of cards) {
    assert.ok(box.left >= 0 && box.right <= 320 && box.bottom <= 568);
    assert.ok(box.width >= 36 && box.height >= 36);
  }
});
