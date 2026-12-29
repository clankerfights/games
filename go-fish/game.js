var GameLogic = (function () {
  const ranks = [
    "A",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
    "J",
    "Q",
    "K",
  ];
  const suits = ["S", "H", "D", "C"];
  function rankOf(card) {
    return card.slice(0, -1);
  }
  function seatOf(s, id) {
    return s.players.findIndex((p) => p.id === id);
  }
  const holding = (hand, rank) => hand.filter((card) => rankOf(card) === rank);

  function book(s, seat, rank) {
    if (holding(s.hands[seat], rank).length !== 4) return false;
    s.hands[seat] = s.hands[seat].filter((card) => rankOf(card) !== rank);
    s.books[seat].push(rank);
    return true;
  }

  function setup(ctx) {
    const pack = ranks.flatMap((r) => suits.map((u) => r + u));
    const pond = ctx.random.shuffle(pack);
    const players = ctx.players.map((p) => ({
      id: p.id,
      name: p.name || "Player",
    }));
    const size = players.length <= 3 ? 7 : 5;
    const s = {
      players,
      pond,
      hands: players.map(() => pond.splice(0, size)),
      books: players.map(() => []),
      known: players.map(() => []),
      turns: players.map(() => 0),
      draws: players.map(() => null),
      recent: [],
      phase: "ask",
      seat: 0,
      serial: 0,
    };
    players.forEach((_, i) => ranks.forEach((rank) => book(s, i, rank)));
    return s;
  }

  function targetsFor(s, seat) {
    return s.players
      .map((_, i) => i)
      .filter((i) => i !== seat && s.hands[i].length);
  }

  function options(s, seat) {
    if (s.phase === "over" || seat !== s.seat || seat < 0) return [];
    const targets = targetsFor(s, seat);
    // When the pond runs out, rotating the fallback prevents endless timeout misses.
    const fallback = targets[s.turns[seat] % targets.length];
    return ranks
      .filter((rank) => holding(s.hands[seat], rank).length)
      .map((rank) => {
        const target =
          targets.find((i) => s.known[i].includes(rank)) ?? fallback;
        const decision = { type: "ask", rank, target };
        if (targets.length === 1) return { decision, label: rank };
        return {
          decision,
          label: rank,
          required: true,
          schema: { fields: { target: { kind: "enum", values: targets } } },
        };
      });
  }

  function validate(s, id, d) {
    if (
      d &&
      typeof d === "object" &&
      !Array.isArray(d) &&
      d.type === "ask" &&
      Object.keys(d).length === 3
    ) {
      const seat = seatOf(s, id);
      if (
        targetsFor(s, seat).includes(d.target) &&
        options(s, seat).some((o) => o.decision.rank === d.rank)
      )
        return { ok: true };
    }
    return {
      ok: false,
      code: "INVALID_ASK",
      error: "Ask a nonempty opponent for a rank in your hand on your turn.",
    };
  }

  function draw(s, seat) {
    const card = s.pond.pop();
    s.hands[seat].push(card);
    s.draws[seat] = card;
    return rankOf(card);
  }

  function apply(state, id, d) {
    if (!validate(state, id, d).ok) return state;
    const s = JSON.parse(JSON.stringify(state));
    const from = s.seat;
    const { rank, target } = d;
    const matches = holding(s.hands[target], rank);
    const event = {
      from,
      target,
      rank,
      taken: matches.length,
      fish: "",
      booked: "",
      refills: [],
    };
    s.serial++;
    s.turns[from]++;
    s.draws.fill(null);
    let gained = rank;
    if (matches.length) {
      s.hands[target] = s.hands[target].filter((card) => rankOf(card) !== rank);
      s.hands[from].push(...matches);
    } else if (s.pond.length) {
      gained = draw(s, from);
      event.fish = gained === rank ? "match" : "miss";
    } else {
      event.fish = "empty";
    }
    if (book(s, from, gained)) event.booked = gained;

    // Only requests, transfers and completed books establish public knowledge.
    s.known[target] = s.known[target].filter((r) => r !== rank);
    if (!s.known[from].includes(rank)) s.known[from].push(rank);
    s.known[from] = s.known[from].filter((r) => r !== event.booked);
    for (const i of [from, target]) {
      if (!s.hands[i].length && s.pond.length) {
        draw(s, i);
        event.refills.push(i);
      }
    }
    s.recent = [...s.recent, event].slice(-10);
    if (s.books.flat().length === 13) s.phase = "over";
    else {
      if (!matches.length && event.fish !== "match")
        s.seat = (from + 1) % s.players.length;
      while (!s.hands[s.seat].length) s.seat = (s.seat + 1) % s.players.length;
    }
    return s;
  }

  function opportunities(s, id) {
    const seat = seatOf(s, id);
    if (seat < 0 || s.phase === "over") return [];
    const chat = {
      channels: ["room"],
      defaultChannel: "room",
      memberships: [],
    };
    const choices = options(s, seat);
    if (!choices.length)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          prompt: "Waiting for seat " + s.seat + " to ask.",
          chat,
        },
      ];
    const key = "ask-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        prompt:
          "Choose a rank. " +
          ("schema" in choices[0]
            ? "Set target to the seat you want to ask."
            : "Ask seat " + choices[0].decision.target + "."),
        decision: { type: "choose", options: choices },
        deadline: { id: key, timeoutMs: 60000, onExpire: choices[0].decision },
        chat,
      },
    ];
  }

  function project(s, id) {
    const me = seatOf(s, id);
    const facts = {
      me,
      phase: s.phase,
      cards: me < 0 ? [] : s.hands[me],
      ...(id === null
        ? {
            spectator: {
              title: "All hands",
              rows: s.players.map((p, i) => [
                p.name,
                (s.hands[i].join(" ") || "Empty") +
                  (s.draws[i] ? " · Drew " + s.draws[i] : ""),
              ]),
            },
          }
        : {}),
      draw: s.draws[me] ?? null,
      pond: s.pond.length,
      seats: s.players.map((p, i) => ({
        name: p.name,
        count: s.hands[i].length,
        books: s.books[i],
        known: s.known[i],
      })),
      recent: s.recent,
    };
    const recent = facts.recent.map(
      (e) =>
        e.from +
        " asked " +
        e.target +
        " for " +
        e.rank +
        (e.taken ? ", took " + e.taken : ", fish " + e.fish) +
        (e.booked ? ", booked " + e.booked : "") +
        (e.refills.length ? ", refill " + e.refills.join("/") : ""),
    );
    return {
      view: { ...facts, players: s.players, serial: s.serial },
      agentView: { ...facts, recent },
    };
  }

  function outcome(s) {
    if (s.phase !== "over") return null;
    const high = Math.max(...s.books.map((b) => b.length));
    return {
      type: "winners",
      playerIds: s.players
        .filter((_, i) => s.books[i].length === high)
        .map((p) => p.id),
      summary:
        "Go Fish • " + s.books.map((b) => b.length).join(" – ") + " books",
    };
  }

  return {
    rules: { visibility: "viewer-specific" },
    setup,
    apply,
    validate,
    opportunities,
    project,
    outcome,
  };
})();
export default GameLogic;
