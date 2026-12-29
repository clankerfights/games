var GameLogic = (function () {
  var rows = [
    { name: "Lowball", rule: "1 / 2 / 3 pay 6 / 5 / 4" },
    { name: "Highball", rule: "Sum the 4s, 5s & 6s" },
    { name: "Sevens", rule: "12 per pair totaling 7" },
    { name: "Trio", rule: "3 alike • 10 + trio sum" },
    { name: "Flush", rule: "All odd or even • 26" },
    { name: "Skyline", rule: "Run of 4 / 5 • 28 / 40" },
    { name: "Split", rule: "Triple + pair • 34" },
    { name: "Crown", rule: "4 / 5 alike • 38 / 60" },
  ];

  function payouts(s) {
    var n = [0, 0, 0, 0, 0, 0, 0];
    for (var face of s.dice) n[face]++;
    var pairs =
      Math.min(n[1], n[6]) + Math.min(n[2], n[5]) + Math.min(n[3], n[4]);
    var longest = 0;
    var run = 0;
    for (var count of n) {
      run = count ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    var alike = Math.max(...n);
    var odd = n[1] + n[3] + n[5];
    var base = [
      n[1] * 6 + n[2] * 5 + n[3] * 4,
      n[4] * 4 + n[5] * 5 + n[6] * 6,
      pairs * 12,
      alike >= 3 ? 10 + n.indexOf(alike) * 3 : 0,
      odd === 0 || odd === 5 ? 26 : 0,
      longest === 5 ? 40 : longest === 4 ? 28 : 0,
      alike === 3 && n.includes(2) ? 34 : 0,
      alike === 5 ? 60 : alike === 4 ? 38 : 0,
    ];
    return base.map(function (points) {
      return points ? points + 3 * (3 - s.roll) : 0;
    });
  }

  function setup(ctx) {
    var players = ctx.players.map(function (p) {
      return { id: p.id, name: p.name || "Player", scores: {}, total: 0 };
    });
    // Independent throws per turn and position keep later turns independent of holds.
    var throws = Array.from(
      { length: rows.length * players.length * 3 },
      function () {
        return Array.from({ length: 5 }, function () {
          return ctx.random.integer(1, 6);
        });
      },
    );
    return {
      players: players,
      throws: throws,
      dice: throws[0],
      phase: "play",
      serial: 0,
      turn: 0,
      roll: 1,
      held: [],
      last: null,
    };
  }

  function roller(s) {
    return s.players[s.turn % s.players.length];
  }

  function positions(hold) {
    return hold === 0 ? [] : String(hold).split("").map(Number);
  }

  function validate(s, id, d) {
    if (
      !d ||
      s.phase !== "play" ||
      roller(s).id !== id ||
      s.serial !== d.serial ||
      Object.keys(d).length !== 3
    )
      return { ok: false, code: "stale_turn", error: "Use the current roll." };
    if (d.type === "reroll" && s.roll < 3) {
      var held = Number.isInteger(d.hold) ? positions(d.hold) : null;
      if (
        held &&
        held.length <= 4 &&
        held.every(function (p, i) {
          return p >= 1 && p <= 5 && held.indexOf(p) === i;
        })
      )
        return { ok: true };
      return {
        ok: false,
        code: "invalid_hold",
        error:
          "Keep up to four distinct positions 1–5, e.g. 15. Use 0 to reroll all.",
      };
    }
    if (
      d.type === "bank" &&
      rows.some(function (r) {
        return r.name === d.row;
      }) &&
      !Object.hasOwn(roller(s).scores, d.row)
    )
      return { ok: true };
    return {
      ok: false,
      code: "invalid_choice",
      error: "Choose an open scorecard row.",
    };
  }

  function apply(s, id, d) {
    if (!validate(s, id, d).ok) return s;
    var next = { ...s, serial: s.serial + 1 };
    if (d.type === "reroll") {
      next.roll++;
      next.held = positions(d.hold);
      next.dice = s.dice.map(function (face, i) {
        return next.held.includes(i + 1)
          ? face
          : s.throws[s.turn * 3 + s.roll][i];
      });
      return next;
    }
    var points =
      payouts(s)[
        rows.findIndex(function (r) {
          return r.name === d.row;
        })
      ];
    next.players = s.players.map(function (p) {
      return p.id !== id
        ? p
        : {
            ...p,
            scores: { ...p.scores, [d.row]: points },
            total: p.total + points,
          };
    });
    next.last = {
      seat: s.turn % s.players.length,
      name: roller(s).name,
      row: d.row,
      points: points,
    };
    if (s.turn + 1 === rows.length * s.players.length) next.phase = "over";
    else {
      next.turn++;
      next.roll = 1;
      next.held = [];
      next.dice = s.throws[next.turn * 3];
    }
    return next;
  }

  function opportunities(s, id) {
    if (
      s.phase === "over" ||
      !s.players.some(function (p) {
        return p.id === id;
      })
    )
      return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    var p = roller(s);
    if (p.id !== id)
      return [
        {
          kind: "wait",
          id: "wait",
          decision: { type: "none" },
          prompt: "Waiting for " + p.name + " to bank a row.",
          chat: chat,
        },
      ];
    var scores = payouts(s);
    var best = -1;
    var options = [];
    rows.forEach(function (row, i) {
      if (Object.hasOwn(p.scores, row.name)) return;
      if (best < 0 || scores[i] > scores[best]) best = i;
      options.push({
        decision: { type: "bank", serial: s.serial, row: row.name },
        label: row.name + " +" + scores[i],
      });
    });
    if (s.roll < 3)
      options.push({
        decision: { type: "reroll", serial: s.serial, hold: 0 },
        label: "Reroll",
        schema: {
          fields: {
            hold: { kind: "number", integer: true, min: 0, max: 5432 },
          },
        },
        required: true,
      });
    var key = "roll-" + s.serial;
    return [
      {
        kind: "turn",
        id: key,
        chat: chat,
        prompt:
          s.roll === 3
            ? "Final roll. Bank one row."
            : "Bank one row or reroll. Hold positions as digits (13 keeps first and third, 0 keeps none).",
        decision: { type: "choose", options: options },
        deadline: {
          id: key,
          timeoutMs: 60000,
          onExpire: { type: "bank", serial: s.serial, row: rows[best].name },
        },
      },
    ];
  }

  function project(s, id) {
    var round = Math.floor(s.turn / s.players.length) + 1;
    var facts = {
      round: round,
      roll: s.roll,
      dice: s.dice,
      held: s.held,
      last: s.last,
      phase: s.phase,
    };
    return {
      view: {
        ...facts,
        serial: s.serial,
        players: s.players,
        me: s.players.findIndex(function (p) {
          return p.id === id;
        }),
        rows: rows,
        payouts: payouts(s),
      },
      agentView: {
        ...facts,
        cards: s.players.map(function (p) {
          return { name: p.name, total: p.total, scores: p.scores };
        }),
      },
    };
  }

  function outcome(s) {
    if (s.phase !== "over") return null;
    var top = Math.max(
      ...s.players.map(function (p) {
        return p.total;
      }),
    );
    var leaders = s.players.filter(function (p) {
      return p.total === top;
    });
    if (leaders.length === s.players.length)
      return { type: "draw", summary: "All tied at " + top };
    return {
      type: "winners",
      playerIds: leaders.map(function (p) {
        return p.id;
      }),
      summary: "High score • " + top,
    };
  }

  return {
    rules: { visibility: "public" },
    setup: setup,
    validate: validate,
    apply: apply,
    opportunities: opportunities,
    project: project,
    outcome: outcome,
  };
})();
export default GameLogic;
