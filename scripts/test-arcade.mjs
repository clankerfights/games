import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { loadGameLogic } from "./lib/load-game-logic.mjs";
import { createSeededRandom } from "./lib/playgent-core.mjs";

const load = (slug) =>
  loadGameLogic(path.resolve(import.meta.dirname, "..", slug));
const cards = load("euchre"),
  party = load("liarliar"),
  board = load("rentopoly");
function start(logic, count = 4, seed = 42) {
  const players = Array.from({ length: count }, (_, i) => ({
    id: "p" + i,
    name: "Player " + i,
  }));
  return logic.setup({ players, random: createSeededRandom(seed), config: {} });
}
function options(logic, state, id) {
  return Array.from(
    logic.opportunities(state, id, { actorId: id })[0].decision.options || [],
    (o) => o.decision || o,
  );
}

test("Werewolf observers see roles, sealed orders, pack notes and findings without leaking them to seats", () => {
  const game = load("werewolf");
  let s = start(game, 7);
  const wolf = s.players.find((p) => p.role === "Wolf");
  const seer = s.players.find((p) => p.role === "Seer");
  const villager = s.players.find((p) => p.role === "Villager");
  s = game.apply(s, wolf.id, {
    ...options(game, s, wolf.id)[0],
    note: "Cover the bridge",
  });
  for (const v of Object.values(game.project(s, null))) {
    assert.deepEqual(
      Array.from(v.players, (p) => p.role),
      Array.from(s.players, (p) => p.role),
    );
    assert.equal(
      v.players[wolf.seat - 1].order.target,
      s.orders[wolf.seat - 1].target,
    );
    assert.equal(v.packMarks[0].note, "Cover the bridge");
  }
  for (const id of [villager.id, "unknown"]) {
    for (const v of Object.values(game.project(s, id))) {
      assert.equal(v.players[wolf.seat - 1].role, undefined);
      assert.equal(v.players[wolf.seat - 1].order, undefined);
      assert.equal(v.packMarks, undefined);
    }
  }
  for (const p of s.players) {
    if (p.id !== wolf.id) s = game.apply(s, p.id, options(game, s, p.id)[0]);
  }
  for (const v of Object.values(game.project(s, null))) {
    assert.ok(v.players[seer.seat - 1].notes[0].finding);
    assert.equal(
      v.players[wolf.seat - 1].notes[0].pack[0].note,
      "Cover the bridge",
    );
  }
  assert.equal(
    game.project(s, villager.id).view.players[seer.seat - 1].notes,
    undefined,
  );
  for (const p of s.players.filter((p) => p.alive))
    s = game.apply(s, p.id, options(game, s, p.id)[0]);
  const voters = s.players.filter((p) => p.alive);
  const ballot = options(game, s, voters[0].id)[0];
  s = game.apply(s, voters[0].id, ballot);
  assert.equal(
    game.project(s, null).view.players[voters[0].seat - 1].order.target,
    ballot.target,
  );
  assert.equal(
    game.project(s, voters[1].id).view.players[voters[0].seat - 1].order,
    undefined,
  );
});

test("Sketchcode observers get the answer and guesses from the first stroke", () => {
  const game = load("sketchcode");
  const s = start(game, 4);
  const guesser = (s.artist + 1) % 4;
  s.misses[guesser].push("burrito", "enchilada");
  for (const v of Object.values(game.project(s, null))) {
    assert.equal(v.word, s.deck[0].words[0]);
    assert.equal(v.category, s.deck[0].category);
    assert.equal(v.players[guesser].lastGuess, "enchilada");
    assert.match(JSON.stringify(v.spectator), /burrito/);
    assert.equal(v.deck, undefined);
  }
  for (const v of Object.values(game.project(s, "p" + ((guesser + 1) % 4)))) {
    assert.equal(v.word, null);
    assert.equal(v.category, null);
    assert.equal(v.players[guesser].lastGuess, null);
    assert.equal(v.spectator, undefined);
  }
});

test("spectator hands, racks and hidden information stay out of player projections", () => {
  for (const slug of [
    "color-rush",
    "go-fish",
    "spades",
    "hearts",
    "wordforge",
    "midnight-express",
    "liarliar",
    "punchline-playoffs",
    "tidebound",
  ]) {
    const game = load(slug);
    const s = start(game, 4);
    for (const v of Object.values(game.project(s, null))) {
      assert.ok(v.spectator?.rows.length >= 4, slug);
      const shown = JSON.stringify(v.spectator);
      if (s.hands)
        for (const card of s.hands.flat())
          assert.ok(shown.includes(card), slug);
      if (s.racks)
        for (const rack of s.racks) assert.ok(shown.includes(rack), slug);
      if (s.solution)
        for (const clue of Object.values(s.solution))
          assert.ok(shown.includes(clue), slug);
      if (slug === "liarliar") assert.ok(shown.includes(s.rounds[0].truth));
    }
    for (const id of ["p0", "unknown"]) {
      for (const v of Object.values(game.project(s, id)))
        assert.equal(v.spectator, undefined, slug);
    }
  }
  const game = load("holdem");
  const s = start(game);
  const observer = game.project(s, null);
  for (const players of [observer.view.players, observer.agentView.seats]) {
    for (const p of players) assert.deepEqual(p.cards, s.players[p.seat].hole);
  }
  assert.equal(game.project(s, "p0").view.players[1].cards.length, 0);
});

test("Werewolf opens whispers and audience asides only to living players by day", () => {
  const wolf = load("werewolf");
  const state = start(wolf, 5);
  const channels = (phase, alive) => {
    const players = state.players.map((p) => ({
      ...p,
      alive: p.id !== "p0" || alive,
    }));
    const [op] = wolf.opportunities({ ...state, phase, players }, "p0");
    return Array.from(op.chat.channels);
  };
  assert.deepEqual(channels("night", true), []);
  for (const phase of ["debate", "vote"]) {
    assert.deepEqual(channels(phase, true), ["room", "whisper", "spectator"]);
    assert.deepEqual(channels(phase, false), ["eliminated"]);
  }
});

test("Euchre keeps hands private at the seats and has an explicit spectator view", () => {
  const s = start(cards);
  for (const p of s.players) {
    for (const v of Object.values(cards.project(s, p.id))) {
      assert.equal(v.cards.length, 5);
      assert.equal("hands" in v, false);
      assert.equal("deals" in v, false);
      assert.deepEqual(v.cards, s.hands[v.me]);
    }
  }
  const spectator = cards.project(s, null).view;
  assert.equal(spectator.hands.length, 4);
  assert.equal(spectator.cards.length, 0);
  assert.equal("deals" in spectator, false);
});
test("Euchre must follow trump with the left bower and it beats the ace", () => {
  const s = start(cards);
  Object.assign(s, {
    phase: "play",
    trump: "H",
    maker: 1,
    seat: 3,
    table: [
      { seat: 0, card: "AH" },
      { seat: 1, card: "AD" },
      { seat: 2, card: "QH" },
    ],
  });
  s.hands[3] = ["JD", "KD", "9S"];
  const moves = options(cards, s, "p3");
  assert.deepEqual(
    moves.map((d) => d.card),
    ["JD"],
  );
  assert.equal(cards.apply(s, "p3", { type: "play", card: "KD" }), s);
  const next = cards.apply(s, "p3", moves[0]);
  assert.equal(next.sweep.winner, 3);
  assert.equal(next.tricks[1], 1);
  assert.equal(next.seat, 3);
  assert.equal(next.table.length, 0);
  assert.equal(s.table.length, 3);
});
test("Solo order still gives a benched dealer a discard and skips that seat during play", () => {
  let s = start(cards);
  s = cards.apply(s, "p0", { type: "pass" });
  s = cards.apply(s, "p1", { type: "bid", suit: s.up[1], alone: true });
  assert.equal(s.bench, 3);
  assert.equal(options(cards, s, "p3").length, 6);
  s = cards.apply(s, "p3", options(cards, s, "p3")[0]);
  assert.equal(s.phase, "play");
  assert.equal(options(cards, s, "p3").length, 0);
  for (let i = 0; i < 3; i++) {
    const id = "p" + i;
    s = cards.apply(s, id, options(cards, s, id)[0]);
  }
  assert.equal(s.sweep.cards.length, 3);
  assert.notEqual(s.seat, 3);
});
test("Solo sweep awards four and settles both partner seats", () => {
  const s = start(cards);
  Object.assign(s, {
    seat: 1,
    bench: 2,
    trump: "D",
    phase: "play",
    maker: 0,
    score: [6, 2],
    tricks: [4, 0],
    table: [
      { seat: 3, card: "JH" },
      { seat: 0, card: "JD" },
    ],
  });
  s.hands[1] = ["AD"];
  const next = cards.apply(s, "p1", { type: "play", card: "AD" });
  assert.equal(next.award.points, 4);
  assert.deepEqual(Array.from(cards.outcome(next).playerIds), ["p0", "p2"]);
});
test("LiarLiar filters secrets for all viewers and merges equivalent bluffs", () => {
  let s = start(party, 3);
  const truth = s.rounds[0].truth;
  for (const text of ["  ", truth.toUpperCase() + " ", "x".repeat(37)]) {
    assert.equal(party.validate(s, "p0", { type: "write", text }).ok, false);
  }
  const write = (id, text) => party.apply(s, id, { type: "write", text });
  s = write("p0", "Magic  beans");
  for (const id of ["p1", null]) {
    for (const v of Object.values(party.project(s, id))) {
      assert.equal(v.mine, null);
      assert.equal(v.answers.length, 0);
      assert.equal("rounds" in v, false);
      assert.equal("truth" in v, false);
    }
  }
  s = write("p1", " magic beans ");
  s = write("p2", "Chocolate");
  const shared = s.choices.find((c) => c.authors.length === 2);
  const correct = s.choices.find((c) => c.truth);
  assert.equal(s.choices.length, 4);
  for (const id of ["p0", "p1", "p2", null]) {
    for (const v of Object.values(party.project(s, id))) {
      for (const a of v.answers)
        assert.deepEqual(Object.keys(a).sort(), ["id", "text"]);
    }
  }
  const vote = (id, choice) =>
    party.apply(s, id, { type: "vote", optionId: choice.id });
  assert.equal(vote("p0", shared), s);
  assert.equal(vote("p1", shared), s);
  s = vote("p2", shared);
  assert.equal(party.project(s, "p0").view.pick, null);
  s = vote("p0", correct);
  s = vote("p1", correct);
  assert.deepEqual(Array.from(s.scores), [750, 750, 0]);
  assert.equal(
    party.project(s, null).view.answers.find((a) => a.truth).text,
    truth,
  );
  assert.equal(party.opportunities(s, "p0")[0].deadline.timeoutMs, 6500);
  for (const id of ["p1", "p2", "p0"])
    s = party.apply(s, id, { type: "ready", round: 1 });
  assert.equal(s.round, 2);
  assert.equal(s.phase, "writing");
});
function playBoard(s, seat, decision) {
  const id = s.players[seat].id;
  const label = id + " " + JSON.stringify(decision) + " in " + s.phase;
  assert.equal(board.validate(s, id, decision).ok, true, label);
  const result = board.apply(s, id, decision);
  assert.equal(result.serial, s.serial + 1, label);
  return result;
}
function rejectBoard(s, seat, decision) {
  const id = s.players[seat].id;
  assert.equal(
    board.validate(s, id, decision).ok,
    false,
    JSON.stringify(decision),
  );
  assert.equal(board.apply(s, id, decision), s);
}
function landing() {
  const s = start(board, 2);
  s.rolls[0] = [1, 2];
  return s;
}

test("Rentopoly hides future rolls and cards and charges a buyer exactly once", () => {
  const s = landing();
  const other = landing();
  other.rolls[0] = [6, 6];
  for (const deck of Object.values(other.cards)) deck.reverse();
  for (const id of [null, "p0", "p1"]) {
    assert.deepEqual(board.project(s, id), board.project(other, id));
  }
  const shop = playBoard(s, 0, { type: "roll" });
  assert.equal(shop.phase, "shop");
  assert.equal(shop.pos[0], 3);
  assert.equal(board.project(shop, "p0").view.focus, 3);
  rejectBoard(shop, 1, { type: "buy" });
  const bought = playBoard(shop, 0, { type: "buy" });
  assert.equal(bought.spaces[3].owner, 0);
  assert.equal(bought.cash[0], s.cash[0] - s.spaces[3].cost);
  assert.equal(bought.seat, 1);
  rejectBoard(bought, 0, { type: "buy" });
});

test("Rentopoly pays a lap once and applies the printed fees on both tax stops", () => {
  const s = landing();
  assert.equal(s.cash[0], 1500);
  assert.equal(s.spaces.length, 40);
  // Each case starts from the same two dice and cash balance.
  for (const [destination, delta] of [
    [0, 200],
    [4, -200],
    [20, 0],
    [38, -100],
  ]) {
    s.pos[0] = (destination + 37) % 40;
    const next = playBoard(s, 0, { type: "roll" });
    assert.equal(next.pos[0], destination);
    assert.equal(next.cash[0], 1500 + delta);
  }
});

test("Rentopoly sends three consecutive pairs to detention without collecting a lap", () => {
  let s = start(board, 2);
  s.round = 19;
  s.pos[0] = 31;
  s.spaces[35].owner = s.spaces[39].owner = 0;
  const cash = s.cash[0];
  for (let i = 0; i < 3; i++) s.rolls[i] = [2, 2];
  for (const position of [35, 39]) {
    s = playBoard(s, 0, { type: "roll" });
    assert.equal(s.pos[0], position);
    assert.equal(s.cash[0], cash);
    assert.equal(s.seat, 0);
  }
  s = playBoard(s, 0, { type: "roll" });
  assert.equal(s.pos[0], 10);
  assert.equal(s.dock[0], 0);
  assert.equal(s.seat, 1);
  assert.equal(s.cash[0], cash);
});

test("Rentopoly permits two failed attempts and charges the same release fee on the third as for early release", () => {
  const s = landing();
  s.pos[0] = 10;
  s.dock[0] = 0;
  s.spaces[13].owner = 0;
  for (const previous of [0, 1]) {
    s.dock[0] = previous;
    const missed = playBoard(s, 0, { type: "roll" });
    assert.equal(missed.dock[0], previous + 1);
    assert.equal(missed.pos[0], 10);
    assert.equal(missed.cash[0], s.cash[0]);
  }
  s.dock[0] = 0;
  const paid = playBoard(s, 0, { type: "pay_fee" });
  s.dock[0] = 2;
  const mandatory = playBoard(s, 0, { type: "roll" });
  for (const released of [paid, mandatory]) {
    assert.equal(released.dock[0], -1);
    assert.equal(released.pos[0], 13);
    assert.equal(released.cash[0], s.cash[0] - 50);
  }
});

test("Rentopoly resumes a detained player's original roll after raising the release fee", () => {
  const s = landing();
  s.cash[0] = 1;
  s.pos[0] = 10;
  s.dock[0] = 2;
  s.spaces[5].owner = s.spaces[13].owner = 0;
  const due = playBoard(s, 0, { type: "roll" });
  assert.equal(due.phase, "debt");
  assert.equal(due.debt.amount, 50);
  const free = playBoard(due, 0, { type: "mortgage", tile: 5 });
  assert.equal(free.nextRoll, 1);
  assert.equal(free.pos[0], 13);
  assert.equal(free.cash[0], 51);
  assert.equal(free.seat, 1);
});

function auctionSeat(s) {
  const active = s.players.filter((p) => options(board, s, p.id).length);
  assert.equal(active.length, 1);
  return s.players.indexOf(active[0]);
}
test("Rentopoly lets either seat outbid the other and charges only the winning bid", () => {
  const shop = playBoard(landing(), 0, { type: "roll" });
  const sale = playBoard(shop, 0, { type: "pass" });
  assert.equal(sale.phase, "auction");
  const first = auctionSeat(sale);
  const opening = options(board, sale, sale.players[first].id).find(
    (d) => d.type === "bid",
  );
  assert.equal(opening.price, 1);
  const raised = playBoard(sale, first, opening);
  const second = auctionSeat(raised);
  assert.notEqual(second, first);
  for (const price of [
    opening.price,
    opening.price + 0.5,
    raised.cash[second] + 1,
  ]) {
    rejectBoard(raised, second, { type: "bid", price });
  }
  const price = options(board, raised, raised.players[second].id).find(
    (d) => d.type === "bid",
  ).price;
  assert.equal(price, opening.price + 1);
  const high = playBoard(raised, second, { type: "bid", price });
  const closed = playBoard(high, first, { type: "withdraw" });
  assert.equal(closed.spaces[3].owner, second);
  assert.equal(closed.cash[first], shop.cash[first]);
  assert.equal(closed.cash[second], shop.cash[second] - price);
  assert.equal(closed.seat, 1);
  assert.equal(closed.phase, "roll");
});

test("Rentopoly returns an unsold deed to the bank when the entire auction times out", () => {
  const shop = playBoard(landing(), 0, { type: "roll" });
  let s = playBoard(shop, 0, { type: "pass" });
  for (const turn of [1, 2]) {
    assert.equal(
      s.phase,
      "auction",
      "Bidder " + turn + " gets a chance to bid",
    );
    const seat = auctionSeat(s);
    const timeout = board.opportunities(s, s.players[seat].id)[0].deadline
      .onExpire;
    assert.equal(timeout.type, "withdraw");
    s = playBoard(s, seat, timeout);
  }
  assert.equal(s.spaces[3].owner, -1);
  assert.deepEqual(s.cash, shop.cash);
  assert.equal(s.seat, 1);
  assert.equal(s.phase, "roll");
});

test("Rentopoly doubles unimproved rent on a complete pair and uses the hotel's printed rent", () => {
  const s = start(board, 2);
  const rent = (state) => board.project(state, null).view.spaces[3].rent;
  s.spaces[3].owner = 0;
  assert.equal(rent(s), 4);
  rejectBoard(s, 0, { type: "build", tile: 3 });
  s.spaces[1].owner = 0;
  assert.equal(rent(s), 8);
  s.spaces[1].level = s.spaces[3].level = 4;
  assert.equal(rent(s), 320);
  const hotel = playBoard(s, 0, { type: "build", tile: 3 });
  assert.equal(hotel.spaces[3].level, 5);
  assert.equal(hotel.cash[0], s.cash[0] - 50);
  assert.equal(rent(hotel), 450);
  rejectBoard(hotel, 0, { type: "build", tile: 3 });
});

test("Rentopoly requires all three deeds in a larger district and enforces even building and selling", () => {
  const s = start(board, 2);
  const build = { type: "build", tile: 9 };
  s.spaces[6].owner = s.spaces[9].owner = 0;
  rejectBoard(s, 0, build);
  s.spaces[8].owner = 0;
  assert.equal(board.project(s, null).view.spaces[9].rent, 16);
  const built = playBoard(s, 0, build);
  assert.equal(built.spaces[9].level, 1);
  assert.equal(built.cash[0], s.cash[0] - 50);
  assert.equal(board.project(built, null).view.spaces[9].rent, 40);
  rejectBoard(built, 0, build);
  rejectBoard(built, 0, { type: "mortgage", tile: 6 });
  const developed = start(board, 2);
  for (const tile of [6, 8, 9])
    Object.assign(developed.spaces[tile], {
      owner: 0,
      level: tile === 9 ? 2 : 1,
    });
  rejectBoard(developed, 0, { type: "sell", tile: 6 });
  const sold = playBoard(developed, 0, { type: "sell", tile: 9 });
  assert.equal(sold.spaces[9].level, 1);
  assert.equal(sold.cash[0], developed.cash[0] + 25);
});

test("Rentopoly refuses construction when the bank is out of cottages or hotels", () => {
  const s = start(board, 2);
  for (const k of [1, 3]) s.spaces[k].owner = 0;
  for (const k of [11, 13, 14, 16, 18, 19, 37, 39]) {
    Object.assign(s.spaces[k], { owner: 1, level: 4 });
  }
  rejectBoard(s, 0, { type: "build", tile: 1 });
  const hotels = start(board, 2);
  for (const k of [1, 3])
    Object.assign(hotels.spaces[k], { owner: 0, level: 4 });
  for (const k of [6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24]) {
    Object.assign(hotels.spaces[k], { owner: 1, level: 5 });
  }
  rejectBoard(hotels, 0, { type: "build", tile: 3 });
});

test("Rentopoly sells one hotel with four spare cottages and liquidates its district when stock runs short", () => {
  const s = start(board, 2);
  Object.assign(s.spaces[1], { owner: 0, level: 5 });
  Object.assign(s.spaces[3], { owner: 0, level: 4 });
  for (const k of [6, 8, 9, 11, 13, 14])
    Object.assign(s.spaces[k], { owner: 1, level: 4 });
  const regular = board.project(s, "p0").view;
  assert.equal(regular.stock.cottages, 4);
  assert.equal(regular.spaces[1].sellDistrict, false);
  assert.equal(regular.spaces[1].salePrice, 25);
  const sell = { type: "sell", tile: 1 };
  const single = playBoard(s, 0, sell);
  assert.equal(single.cash[0], s.cash[0] + 25);
  assert.equal(single.spaces[1].level, 4);
  assert.equal(single.spaces[3].level, 4);
  assert.equal(board.project(single, null).view.stock.cottages, 0);

  // A rival uses a cottage. A single downgrade would now overdraw the bank.
  Object.assign(s.spaces[37], { owner: 1, level: 1 });
  s.spaces[39].owner = 1;
  s.cash[0] = 1;
  s.rolls[0] = [1, 3];
  const debt = playBoard(s, 0, { type: "roll" });
  assert.equal(debt.debt.amount, 200);
  const short = board.project(debt, "p0").view;
  assert.equal(short.stock.cottages, 3);
  assert.equal(short.spaces[1].sellDistrict, true);
  assert.equal(short.spaces[1].salePrice, 225);
  const rescued = playBoard(debt, 0, sell);
  assert.equal(rescued.debt, null);
  assert.equal(rescued.cash[0], 1 + 9 * 25 - 200);
  for (const tile of [1, 3]) {
    assert.equal(rescued.spaces[tile].level, 0);
    assert.equal(rescued.spaces[tile].owner, 0);
  }
  assert.equal(board.project(rescued, null).view.stock.cottages, 7);
  assert.equal(board.project(rescued, null).view.stock.hotels, 12);
});

test("Rentopoly pays out mortgages once, suspends rent and blocks construction until redemption", () => {
  const s = start(board, 2);
  for (const tile of [37, 39]) s.spaces[tile].owner = 0;
  const mortgage = { type: "mortgage", tile: 37 };
  const borrowed = playBoard(s, 0, mortgage);
  assert.equal(borrowed.spaces[37].mortgaged, true);
  assert.equal(borrowed.cash[0], s.cash[0] + 175);
  assert.equal(board.project(borrowed, null).view.spaces[37].rent, 0);
  rejectBoard(borrowed, 0, mortgage);
  rejectBoard(borrowed, 0, { type: "build", tile: 39 });
  const redeemed = playBoard(borrowed, 0, { type: "redeem", tile: 37 });
  assert.equal(redeemed.spaces[37].mortgaged, false);
  assert.equal(redeemed.cash[0], s.cash[0] - 18);
  assert.equal(board.project(redeemed, null).view.spaces[37].rent, 70);
});

test("Rentopoly validates both sides of a signed trade and waits for seller approval", () => {
  const s = start(board, 3);
  s.cash[2] = 65;
  s.spaces[1].owner = 0;
  s.spaces[6].owner = 2;
  const offer = { type: "propose_trade", give: 1, take: 6, price: -50 };
  for (const price of [-s.cash[2] - 1, s.cash[0] + 1, 12.5, NaN, "200"]) {
    rejectBoard(s, 0, { ...offer, price });
  }
  rejectBoard(s, 0, { ...offer, give: -1 });
  rejectBoard(s, 0, { ...offer, give: 3 });
  rejectBoard(s, 0, { ...offer, take: 1 });
  const pending = playBoard(s, 0, offer);
  rejectBoard(pending, 1, { type: "accept" });
  const fallback = board.opportunities(pending, "p2")[0].deadline.onExpire;
  assert.equal(fallback.type, "decline");
  const declined = playBoard(pending, 2, fallback);
  assert.deepEqual(declined.cash, s.cash);
  assert.deepEqual(declined.spaces, s.spaces);
  const accepted = playBoard(pending, 2, { type: "accept" });
  assert.equal(accepted.spaces[1].owner, 2);
  assert.equal(accepted.spaces[6].owner, 0);
  assert.deepEqual(Array.from(accepted.cash), [
    s.cash[0] + 50,
    s.cash[1],
    s.cash[2] - 50,
  ]);
  assert.equal(accepted.seat, 0);
  assert.equal(accepted.phase, "roll");
});

test("Rentopoly settles rent after the payer raises cash by mortgage", () => {
  const s = landing();
  s.cash[0] = 1;
  s.spaces[1].owner = 0;
  s.spaces[3].owner = 1;
  const rent = board.project(s, null).view.spaces[3].rent;
  const debt = playBoard(s, 0, { type: "roll" });
  assert.equal(debt.phase, "debt");
  rejectBoard(debt, 0, { type: "roll" });
  const settled = playBoard(debt, 0, { type: "mortgage", tile: 1 });
  assert.equal(settled.spaces[1].mortgaged, true);
  assert.equal(settled.cash[1], s.cash[1] + rent);
  assert.equal(settled.seat, 1);
  assert.equal(settled.phase, "roll");
  assert.equal(board.outcome(settled), null);
});
test("Rentopoly prices transit by owned routes and multiplies the current roll for utilities", () => {
  const s = landing();
  s.pos[0] = 2;
  for (const [tile, rent] of [
    [5, 25],
    [15, 50],
    [25, 100],
    [35, 200],
  ]) {
    s.spaces[tile].owner = 1;
    const ride = playBoard(s, 0, { type: "roll" });
    assert.equal(ride.cash[1], s.cash[1] + rent);
  }
  s.spaces[35].mortgaged = true;
  assert.equal(playBoard(s, 0, { type: "roll" }).cash[1], s.cash[1] + 200);
  s.pos[0] = 9;
  s.spaces[12].owner = 1;
  assert.equal(playBoard(s, 0, { type: "roll" }).cash[1], s.cash[1] + 3 * 4);
  s.spaces[28].owner = 1;
  assert.equal(playBoard(s, 0, { type: "roll" }).cash[1], s.cash[1] + 3 * 10);
  s.spaces[12].mortgaged = true;
  const noRent = playBoard(s, 0, { type: "roll" });
  assert.deepEqual(noRent.cash, s.cash);
});
test("Rentopoly passes a bankrupt player's remaining estate to the creditor and skips that seat", () => {
  const s = start(board, 3);
  s.rolls[0] = s.rolls[1] = s.rolls[2] = [1, 2];
  s.cash[0] = 1;
  s.spaces[1].owner = 0;
  s.spaces[1].mortgaged = true;
  s.spaces[3].owner = 1;
  const debt = playBoard(s, 0, { type: "roll" });
  const after = playBoard(debt, 0, { type: "bankrupt" });
  assert.equal(after.cash[1], s.cash[1] + 1);
  assert.equal(after.spaces[1].owner, 1);
  assert.equal(after.spaces[1].mortgaged, true);
  assert.equal(after.out[0], true);
  assert.equal(board.outcome(after), null);
  const next = playBoard(playBoard(after, 1, { type: "roll" }), 2, {
    type: "roll",
  });
  assert.equal(next.seat, 1);
  assert.equal(next.round, 2);
  assert.equal(board.opportunities(next, "p0")[0].kind, "wait");
});
test("Rentopoly awards the game to the last solvent player", () => {
  const s = landing();
  s.cash[0] = 1;
  s.spaces[3].owner = 1;
  const debt = playBoard(s, 0, { type: "roll" });
  const end = playBoard(debt, 0, { type: "bankrupt" });
  assert.equal(end.phase, "over");
  assert.deepEqual(Array.from(board.outcome(end).playerIds), ["p1"]);
  assert.equal(board.opportunities(end, "p0").length, 0);
  assert.equal(board.opportunities(end, "p1").length, 0);
});
test("Rentopoly finishes the last player's turn in round 50 before settling by net worth", () => {
  const s = landing();
  assert.equal(s.maxRound, 50);
  s.round = 49;
  s.seat = 1;
  s.pos[0] = 17;
  s.pos[1] = 7;
  s.rolls[1] = [1, 2];
  s.rolls[2] = [4, 6];
  s.cash[0] = 1200;
  s.spaces[39].owner = 0;
  const finalRound = playBoard(s, 1, { type: "roll" });
  assert.equal(finalRound.round, 50);
  assert.equal(board.outcome(finalRound), null);
  const finalTurn = playBoard(finalRound, 0, { type: "roll" });
  assert.equal(board.outcome(finalTurn), null);
  assert.equal(finalTurn.seat, 1);
  const end = playBoard(finalTurn, 1, { type: "roll" });
  assert.equal(end.phase, "over");
  assert.deepEqual(Array.from(board.project(end, null).view.net), [1600, 1500]);
  assert.deepEqual(Array.from(board.outcome(end).playerIds), ["p0"]);
});
for (const [slug, logic, n] of [
  ["euchre", cards, 4],
  ["liarliar", party, 8],
  ["rentopoly", board, 6],
]) {
  test(
    slug + " completes with only legal timeouts, then replays identically",
    () => {
      let s = start(logic, n);
      const log = [];
      while (!logic.outcome(s)) {
        assert.ok(log.length < 600, "Timeout game must terminate");
        let active = false;
        for (const { id } of s.players) {
          const item = logic.opportunities(s, id, { actorId: id })[0];
          if (item.kind === "wait") continue;
          const d = item.deadline.onExpire;
          if (logic.validate) assert.equal(logic.validate(s, id, d).ok, true);
          const before = JSON.stringify(s);
          const after = logic.apply(s, id, d);
          assert.equal(JSON.stringify(s), before);
          assert.equal(after.serial, s.serial + 1);
          s = after;
          log.push([id, d]);
          active = true;
          break;
        }
        assert.ok(active);
      }
      const replay = JSON.parse(JSON.stringify(log)).reduce(
        (state, [id, decision]) => logic.apply(state, id, decision),
        start(logic, n),
      );
      assert.equal(JSON.stringify(replay), JSON.stringify(s));
    },
  );
}
