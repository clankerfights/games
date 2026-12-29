import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { chromium } from "@playwright/test";

import { buildTestHtml } from "./lib/html-test-harness.mjs";
import { loadGameLogic } from "./lib/load-game-logic.mjs";
import { createSeededRandom } from "./lib/playgent-core.mjs";

const dir = path.resolve(import.meta.dirname, "../liarliar");
const game = loadGameLogic(dir);
const players = Array.from({ length: 4 }, (_, i) => ({
  id: "p" + i,
  name: "Player " + i,
}));
function start() {
  return game.setup({ players, random: createSeededRandom(42) });
}
function options(s, id) {
  return game.opportunities(s, id)[0]?.decision.options ?? [];
}
function write(s, id, text) {
  return game.apply(s, id, { type: "write", text });
}

test("Agent polls pair anonymous answers with stable IDs and reveal results only after voting", () => {
  let s = start();
  const writeOption = options(s, "p0")[0];
  assert.equal(writeOption.schema.fields.text.freeText, true);
  s = write(s, "p0", "Moon cheese");
  assert.equal(game.opportunities(s, "p0")[0].kind, "wait");
  assert.equal(game.project(s, "p0").agentView.mine, "Moon cheese");
  assert.match(game.project(s, null).view.spectator.rows[1][1], /Moon cheese/);
  for (const id of ["p1", "p2"]) {
    assert.doesNotMatch(JSON.stringify(game.project(s, id)), /Moon cheese/);
  }
  s = write(s, "p1", "moon   CHEESE");
  s = write(s, "p2", "<img src=x>");
  s = write(s, "p3", "Blueberries");
  const ballot = game.project(s, "p0").agentView;
  assert.equal("serial" in ballot, false);
  assert.equal(ballot.standings[0].score, 0);
  const own = ballot.answers.find(
    (a) => a.text.toLowerCase() === "moon cheese",
  );
  const choices = options(s, "p0");
  assert.equal(choices.length, ballot.answers.length - 1);
  for (const { decision, label } of choices) {
    assert.equal(label, "vote(" + decision.optionId + ")");
    assert.notEqual(decision.optionId, own.id);
    assert.ok(ballot.answers.some((a) => a.id === decision.optionId));
  }
  const pick = choices[0].decision;
  s = game.apply(s, "p0", pick);
  assert.equal(game.project(s, "p0").agentView.pick, pick.optionId);
  for (const id of [null, "p1", "p2"]) {
    const agent = game.project(s, id).agentView;
    assert.equal(agent.pick, null);
    assert.equal(agent.standings[0].locked, true);
    assert.doesNotMatch(
      JSON.stringify(agent),
      /"truth"|"authors"|"voters"|"recap"/,
    );
  }
  s = game.apply(s, "p1", pick);
  for (const id of ["p2", "p3"]) {
    s = game.apply(s, id, { type: "vote", optionId: own.id });
  }
  const revealed = game.project(s, "p0").agentView;
  assert.equal(revealed.recap.fooled, 2);
  assert.equal(
    revealed.recap.correct,
    revealed.answers.find((a) => a.truth).id === pick.optionId,
  );
  assert.equal(revealed.standings[0].gain, s.gain[0]);
  assert.equal("recap" in game.project(s, null).agentView, false);
});

test("Agents can finish all five rounds using the poll and its choices", () => {
  let s = start();
  for (let round = 1; round <= 5; round++) {
    for (const phase of ["writing", "voting", "results"]) {
      if (phase === "results" && round === 5) break;
      for (const { id } of players) {
        const poll = game.project(s, id).agentView;
        assert.equal(poll.round, round);
        assert.equal(poll.phase, phase);
        const offered = options(s, id);
        let action = offered[0].decision;
        if (phase === "writing") {
          action = { ...action, text: "Moon " + poll.me };
        } else if (phase === "voting") {
          const pick = poll.answers.find((a) => a.text !== poll.mine);
          action = offered.find(
            (o) => o.label === "vote(" + pick.id + ")",
          ).decision;
        } else {
          assert.equal(action.round, round);
          assert.equal(typeof poll.recap.correct, "boolean");
        }
        assert.equal(game.validate(s, id, action).ok, true);
        s = game.apply(s, id, action);
      }
    }
  }
  assert.equal(game.project(s, "p0").agentView.phase, "over");
  assert.ok(game.outcome(s));
});

async function openGame(t, viewport) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  let html = buildTestHtml({
    rawHtml: readFileSync(path.join(dir, "index.html"), "utf8"),
    additionalFiles: {},
    libraries: ["motion", "arcade"],
  });
  for (const file of ["motion-v12.38.0.min.js", "arcade-v1.js"]) {
    const code = readFileSync(
      path.join(import.meta.dirname, "vendor", file),
      "utf8",
    );
    html = html.replace(
      /<script src="\/lib\/\w+\.js"><\/script>/,
      () => "<script>" + code + "</script>",
    );
  }
  await page.setContent(
    html.replace(
      "window.__playgentPush =",
      `
    window.sent = [];
    playgent.submitAction = (d) => window.sent.push(d);
    playgent.onActionRejected = (cb) => window.reject = cb;
    window.__playgentPush =`,
    ),
  );
  async function push(s, id = "p0") {
    await page.evaluate(
      (args) => window.__playgentPush(...args),
      [game.project(s, id).view, options(s, id), id, players, null],
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(
      await page.evaluate(() => window.__playgentCheckLayout()),
      [],
    );
  }
  const sent = () => page.evaluate(() => window.sent.splice(0));
  return { page, push, sent };
}

test("Keyboard edits and ballot focus survive simultaneous updates, rejection and retries", async (t) => {
  const { page, push, sent } = await openGame(t, { width: 1280, height: 800 });
  const keys = page.keyboard;
  let s = start();
  await push(s);
  await keys.press("/");
  const input = page.locator("#bluff");
  assert.ok(await input.evaluate((el) => el.matches(":focus")));
  await keys.type("Blueberry");
  await keys.press("ArrowLeft");
  s = write(s, "p1", "Plum");
  s = write(s, "p2", "<img src=x>");
  await push(s);
  assert.equal(await input.inputValue(), "Blueberry");
  assert.equal(await input.evaluate((el) => el.selectionStart), 8);
  // Arcade must not overwrite the native range of an input that stayed mounted.
  await input.evaluate((el) => el.setSelectionRange(2, 7, "backward"));
  await push(s);
  assert.deepEqual(
    await input.evaluate((el) => [
      el.selectionStart,
      el.selectionEnd,
      el.selectionDirection,
    ]),
    [2, 7, "backward"],
  );
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await input.dispatchEvent("keydown", { key: "Enter", repeat: true });
  assert.deepEqual(await sent(), []);
  await keys.press("Enter");
  await push(s);
  await keys.press("Enter");
  assert.deepEqual(await sent(), [{ type: "write", text: "Blueberry" }]);
  await page.evaluate(() => window.reject("Try again"));
  await keys.press("Enter");
  assert.deepEqual(await sent(), [{ type: "write", text: "Blueberry" }]);
  s = write(s, "p0", "Blueberry");
  s = write(s, "p3", "Oatmeal");
  await push(s);
  assert.equal(await page.locator("img").count(), 0);
  const alphabet = "abcdefghij";
  const own = s.choices.findIndex((a) => a.text === "Blueberry");
  const target = s.choices.findIndex((a) => a.text === "Plum");
  const key = alphabet[target];
  await keys.press(alphabet[own]);
  assert.equal(await page.locator(".answer:focus").count(), 0);
  await page.locator("[data-help]").click();
  await keys.press(key);
  assert.equal(await page.locator(".answer:focus").count(), 0);
  await keys.press("Escape");
  await keys.press(key);
  assert.match(
    await page.locator(".answer:focus").innerText({ timeout: 1000 }),
    /Plum/,
  );
  s = game.apply(s, "p1", options(s, "p1")[0].decision);
  await push(s);
  assert.equal(await page.locator(".answer:focus").count(), 1);
  assert.deepEqual(await sent(), []);
  await keys.press("Enter");
  await keys.press("Space");
  const vote = { type: "vote", optionId: s.choices[target].id };
  assert.deepEqual(await sent(), [vote]);
  await page.evaluate(() => window.reject("Try again"));
  await keys.press("Enter");
  assert.deepEqual(await sent(), [vote]);
  s = game.apply(s, "p0", vote);
  await push(s);
  await keys.press(key);
  await keys.press("Enter");
  assert.deepEqual(await sent(), []);
  for (const id of ["p2", "p3"])
    s = game.apply(s, id, options(s, id)[0].decision);
  await push(s);
  await keys.press("n");
  await keys.press("Enter");
  assert.deepEqual(await sent(), [{ type: "ready", round: 1 }]);
});

test("Narrow ballot keeps focus and sends a single vote per mouse action", async (t) => {
  const { page, push, sent } = await openGame(t, { width: 360, height: 640 });
  let s = start();
  await push(s);
  await page.locator("[data-action-type=write]").click();
  assert.match(await page.locator("#notice").innerText(), /Write a bluff/);
  assert.deepEqual(await sent(), []);
  await page.locator("#bluff").fill("Yams");
  await page.locator("[data-action-type=write]").dblclick();
  assert.deepEqual(await sent(), [{ type: "write", text: "Yams" }]);
  for (const [i, name] of ["Yams", "Peas", "Beans", "Soup"].entries()) {
    s = write(s, "p" + i, name);
  }
  await push(s);
  const target = page.locator("button.answer").last();
  await target.focus();
  s = game.apply(s, "p1", options(s, "p1")[0].decision);
  await push(s);
  assert.ok(await target.evaluate((el) => el.matches(":focus")));
  await target.dblclick();
  assert.deepEqual(await sent(), [
    structuredClone(options(s, "p0").at(-1).decision),
  ]);
  await push(s, null);
  assert.equal(await page.locator("button.answer").count(), 0);
  await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  assert.deepEqual(await sent(), []);
});
