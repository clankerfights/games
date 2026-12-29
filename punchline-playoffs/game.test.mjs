import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "../scripts/lib/html-test-harness.mjs";
import { loadGameLogic } from "../scripts/lib/load-game-logic.mjs";
import { GameEngine } from "../scripts/lib/playgent-core.mjs";

const dir = fileURLToPath(new URL("./", import.meta.url));
const game = loadGameLogic(dir);

function match(size) {
  const players = Array.from({ length: size }, (_, i) => ({
    id: "id-" + i,
    name: "Comic " + (i + 1),
  }));
  return new GameEngine(game, players, {}, 42);
}

function move(engine, id, option = 0, text) {
  const { decision } = engine.getActions(id)[option];
  const d = text === undefined ? decision : { ...decision, text };
  assert.ok(game.validate(engine.state, id, d).ok);
  engine.processAction(id, d);
  assert.equal(game.validate(engine.state, id, d).ok, false);
  assert.equal(game.apply(engine.state, id, d), engine.state);
}

await test("Blind judging hides writers, spotlight choices and unresolved votes", () => {
  const e = match(5);
  const [a, b, c] = e.players.map((p) => p.id);
  const deadline = e.getOpportunities(b)[0].deadline;
  for (const text of [" ", "\u200b", "x".repeat(91), null]) {
    assert.equal(
      game.validate(e.state, a, { ...e.getActions(a)[0].decision, text }).ok,
      false,
    );
  }
  move(e, a, 1, "SECRET JOKE");
  assert.equal(e.getOpportunities(a)[0].kind, "wait");
  assert.deepEqual(e.getOpportunities(b)[0].deadline, deadline);
  assert.ok(e.getProjection(a).agentView.mine.spotlight);
  assert.match(
    e.getProjection(null).view.spectator.rows[0][1],
    /×2 · SECRET JOKE/,
  );
  for (const viewer of [b, c])
    assert.doesNotMatch(
      JSON.stringify(e.getProjection(viewer)),
      /SECRET JOKE|spotlight/,
    );
  for (const p of e.players.slice(1)) move(e, p.id, 0, "Line " + p.name);
  const ballot = e.getProjection(b).agentView.duel;
  const votingDeadline = e.getTurnConfig(b);
  assert.ok(ballot);
  assert.equal(ballot.total, 3);
  assert.doesNotMatch(
    JSON.stringify(ballot),
    /Line Comic 2|author|pick|spotlight/,
  );
  assert.doesNotMatch(JSON.stringify(e.getActions(c)), /SECRET JOKE|Comic/);
  const alternate = game.apply(e.state, a, e.getActions(a)[1].decision);
  move(e, a);
  assert.notDeepEqual(e.getProjection(null), game.project(alternate, null));
  for (const viewer of [b, c]) {
    assert.deepEqual(e.getProjection(viewer), game.project(alternate, viewer));
  }
  assert.deepEqual(e.getTurnConfig(b), votingDeadline);
  move(e, a);
  move(e, a);
  assert.equal(e.getProjection(null).agentView.gallery.length, 5);
  const { agentView } = e.getProjection(a);
  assert.equal(agentView.gallery.length, 5);
  assert.doesNotMatch(JSON.stringify(agentView), /author|votes|pick|spotlight/);
});

await test("Each jury has all non-authors exactly once. Sponsor wins double with saved Spotlight", () => {
  for (const size of [3, 4, 5, 6, 7, 8]) {
    const e = match(size);
    for (let act = 1; act <= 3; act++) {
      const winner = e.players[0].id;
      const sponsor = e.getProjection(winner).agentView.sponsor;
      for (const [i, p] of e.players.entries()) {
        const line =
          i === 0
            ? sponsor
              ? "My " + sponsor.toUpperCase() + "!"
              : "WIN"
            : "X" + i + (sponsor || "");
        move(e, p.id, 0, line);
      }
      const counts = new Map();
      for (const [i, p] of e.players.entries()) {
        for (let j = 0; j < size - 2; j++) {
          const { duel } = e.getProjection(p.id).agentView;
          assert.equal(duel.number, j + 1);
          const pair = [duel.A, duel.B];
          assert.ok(!pair.some((t) => t.startsWith("X" + i)));
          const key = pair.join("|");
          counts.set(key, (counts.get(key) || 0) + 1);
          const pick = pair.findIndex((t) => !t.startsWith("X"));
          move(e, p.id, pick < 0 ? 2 : pick);
        }
      }
      assert.equal(counts.size, size);
      for (const count of counts.values()) assert.equal(count, size - 2);
      const { recap } = e.getProjection(null).agentView;
      assert.ok(recap.every((r) => r.duels.length === 2));
      assert.ok(
        recap.every((r) => r.sponsored === (r.author === 0 && act === 3)),
      );
      assert.equal(
        recap[0].gain,
        act === 3 ? 4 * (2 * (size - 2) + 4) : 2 * (2 * (size - 2) + 2),
      );
      for (const p of e.players) move(e, p.id);
    }
    assert.equal(e.getResult().type, "winners");
    assert.deepEqual(Array.from(e.getResult().playerIds), ["id-0"]);
  }
});

await test("Deadlines alone sustain an all-split game and a draw", () => {
  const e = match(3);
  while (!e.getResult()) {
    for (const { id } of e.players) {
      const [op] = e.getOpportunities(id);
      const d = op.deadline.onExpire;
      assert.ok(
        game.validate(e.state, id, d, {
          cause: "timer",
          deadlineId: op.deadline.id,
        }).ok,
      );
      e.processAction(id, d);
    }
    assert.ok(e.actionLog.length <= 27);
  }
  assert.equal(e.getResult().type, "draw");
  assert.deepEqual(Array.from(e.getView(null).scores), [16, 16, 16]);
});

async function sandbox(t, e) {
  const browser = await chromium.launch();
  t.after(async () => await browser.close());
  const page = await browser.newPage({
    viewport: { width: 340, height: 690 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  function source(path) {
    return readFileSync(new URL(path, import.meta.url), "utf8");
  }
  const html = buildTestHtml({
    rawHtml: source("index.html"),
    libraries: [],
    additionalFiles: {
      "motion.js": source("../scripts/vendor/motion-v12.38.0.min.js"),
      "arcade.js": source("../scripts/vendor/arcade-v1.js"),
    },
  });
  await page.setContent(
    '<iframe sandbox="allow-scripts" style="position:fixed;inset:0;border:0;width:100%;height:100%"></iframe>',
  );
  const frame = page.frames()[1];
  await frame.setContent(html);
  async function push(id) {
    const view = e.getView(id);
    await frame.evaluate(
      (args) => {
        window["__lastAction"] = null;
        window["__playgentPush"](...args);
      },
      [view, e.getActions(id), id, view.players, null],
    );
    assert.deepEqual(
      await frame.evaluate(() => window["__playgentCheckLayout"]()),
      [],
    );
  }
  function action() {
    return frame.evaluate(() => window["__lastAction"]);
  }
  return { page, frame, errors, push, action };
}

await test("Keyboard, mouse, drafts, anonymous spectator and seat switches in a small sandbox", async (t) => {
  const e = match(8);
  e.state.players[2].name = "Long name ".repeat(10);
  const { page, frame, errors, push, action } = await sandbox(t, e);
  const [first, second, third] = e.players.map((p) => p.id);
  await push(first);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.ok(await frame.locator("dialog").isVisible());
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.ok(await frame.locator(".error").isVisible());
  await page.keyboard.type("Nice try, gravity!");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  move(e, second, 0, "<img src=x onerror=alert(1)>");
  await push(first);
  assert.equal(await frame.locator("#line").inputValue(), "Nice try, gravity!");
  assert.equal(
    await frame.locator("#boost").getAttribute("aria-pressed"),
    "true",
  );
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const written = await action();
  assert.equal(written.spotlight, true);
  assert.equal(written.text, "Nice try, gravity!");
  e.processAction(first, written);
  await push(first);
  await push(third);
  await frame.locator("#line").fill("Another draft");
  await push(null);
  assert.equal(await frame.locator("#line").count(), 0);
  await push(third);
  assert.equal(await frame.locator("#line").inputValue(), "");
  await frame.locator("#line").fill("Third line");
  await frame.locator('[data-action-type="write"]').click();
  e.processAction(third, await action());
  for (const p of e.players.slice(3)) move(e, p.id, 0, "W".repeat(90));
  await push(first);
  await page.keyboard.press("b");
  const pick = await action();
  assert.equal(pick.pick, "B");
  e.processAction(first, pick);
  await push(first);
  await frame.locator(".ticket.a").click();
  assert.equal((await action()).pick, "A");
  await push(null);
  assert.equal(await frame.locator("img").count(), 0);
  assert.ok((await frame.locator(".sheet").textContent()).includes("<img"));
  assert.deepEqual(errors, []);
});

await test("A saved Spotlight and whole-word sponsor stay in sync through the final reveal", async (t) => {
  const e = match(3);
  const { page, frame, push, action, errors } = await sandbox(t, e);
  const [first, second, third] = e.players.map((p) => p.id);
  while (e.state.round < 3) {
    for (const { id } of e.players)
      e.processAction(id, e.getTurnConfig(id).onExpire);
  }
  await push(first);
  const word = e.getProjection(first).agentView.sponsor;
  await frame.locator("#line").fill("é" + word);
  assert.doesNotMatch(await frame.locator("#sponsor").textContent(), /✓/);
  await frame.locator("#line").fill(word.toUpperCase() + "!");
  assert.match(await frame.locator("#sponsor").textContent(), /✓/);
  await page.keyboard.press("Enter");
  const line = await action();
  assert.equal(line.spotlight, true);
  e.processAction(first, line);
  move(e, second);
  move(e, third);
  for (const { id } of e.players) move(e, id, 2);
  await push(first);
  assert.ok(e.getProjection(first).agentView.recap[0].sponsored);
  await frame.locator("summary").first().click();
  assert.equal(await frame.locator("details[open] .out").count(), 2);
  await page.keyboard.press("r");
  e.processAction(first, await action());
  move(e, second);
  move(e, third);
  await push(first);
  assert.ok(e.getResult());
  assert.equal(await frame.locator("[data-action-idx]").count(), 0);
  assert.deepEqual(errors, []);
});
