var GameLogic = (function () {
  var powers = {
    Wolf: "hunt",
    Seer: "inspect",
    Doctor: "guard",
    Villager: "suspect",
  };
  function setup(ctx) {
    var n = ctx.players.length;
    var wolves = n >= 10 ? 3 : n >= 7 ? 2 : 1;
    var roles = ctx.random.shuffle(
      ["Seer", "Doctor"].concat(
        Array(wolves).fill("Wolf"),
        Array(n - wolves - 2).fill("Villager"),
      ),
    );
    return {
      players: ctx.players.map(function (p, i) {
        return {
          id: p.id,
          seat: i + 1,
          name: p.name || "Player",
          alive: true,
          role: roles[i],
          notes: [],
        };
      }),
      round: 1,
      phase: "night",
      serial: 0,
      orders: Array(n).fill(null),
      statements: [],
      history: [],
      quiet: 0,
    };
  }
  function living(s) {
    return s.players.filter(function (p) {
      return p.alive;
    });
  }
  function pack(s) {
    return living(s).filter(function (p) {
      return p.role === "Wolf";
    });
  }
  function leader(s) {
    var wolves = pack(s);
    return wolves[(s.round - 1) % wolves.length];
  }
  function actor(s, id) {
    return s.players.find(function (p) {
      return p.id === id;
    });
  }
  function order(s, p) {
    return s.orders[p.seat - 1];
  }
  function marks(s) {
    return pack(s)
      .filter(function (w) {
        return order(s, w);
      })
      .map(function (w) {
        var hunt = order(s, w);
        return { from: w.seat, target: hunt.target, note: hunt.note };
      });
  }

  function message(field, limit) {
    return {
      fields: {
        [field]: {
          kind: "string",
          freeText: true,
          minLength: field === "note" ? 0 : 1,
          maxLength: limit,
        },
      },
    };
  }
  function menu(s, p) {
    if (!p || !p.alive || s.phase === "over" || order(s, p)) return [];
    if (s.phase === "debate")
      return [
        {
          decision: { type: "ready", round: s.round },
          label: "Ready without a statement",
          required: false,
        },
        {
          decision: {
            type: "speak",
            round: s.round,
            text: "Who do you suspect and why?",
          },
          label: "Give a statement & ready",
          schema: message("text", 140),
          required: false,
        },
      ];
    var voting = s.phase === "vote";
    var power = voting ? "vote" : powers[p.role];
    var joint = power === "hunt" && pack(s).length > 1;
    var options = [];
    for (var other of living(s)) {
      if (power === "hunt" && other.role === "Wolf") continue;
      if (
        power === "guard"
          ? other.seat === p.notes.at(-1)?.target
          : other.seat === p.seat
      )
        continue;
      var d = { type: power, round: s.round, target: other.seat };
      var label = power + " #" + other.seat;
      if (joint)
        options.push({
          decision: { ...d, note: "" },
          label: label,
          schema: message("note", 100),
        });
      else
        options.push({
          decision: d,
          label: label,
          ...(voting ? { required: false } : {}),
        });
    }
    // Voting is optional so that the agent interface still offers public chat.
    if (voting)
      options.push({
        decision: { type: "abstain", round: s.round },
        label: "Abstain",
        required: false,
      });
    return options;
  }
  function accepts(s, p, d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return false;
    return menu(s, p).some(function (option) {
      var sample = option.decision;
      if (Object.keys(d).length !== Object.keys(sample).length) return false;
      return Object.keys(sample).every(function (key) {
        var field = option.schema?.fields[key];
        if (!field) return d[key] === sample[key];
        return (
          typeof d[key] === "string" &&
          d[key].length <= field.maxLength &&
          d[key].trim().length >= field.minLength
        );
      });
    });
  }
  function opportunities(s, id) {
    var p = actor(s, id);
    if (!p || s.phase === "over") return [];
    var channel = !p.alive ? "eliminated" : s.phase === "night" ? null : "room";
    var chat = {
      channels:
        channel === "room"
          ? ["room", "whisper", "spectator"]
          : channel
            ? [channel]
            : [],
      defaultChannel: channel,
      memberships: p.alive ? [] : ["eliminated"],
    };
    var options = menu(s, p);
    if (!options.length)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          chat: chat,
          prompt: !p.alive
            ? "You may speak only with the dead."
            : s.phase === "night"
              ? "Choice sealed. Waiting for dawn."
              : "Choice sealed. You can still debate in room chat.",
        },
      ];
    var key = s.phase + "-" + s.round + "-" + p.seat;
    return [
      {
        id: key,
        kind: "turn",
        chat: chat,
        prompt:
          s.phase === "debate"
            ? "Debate, whisper a deal or confide in spectators before signaling readiness."
            : s.phase === "vote"
              ? "Vote to lynch or abstain."
              : "Choose a private night target.",
        decision: { type: "choose", options: options },
        deadline: {
          id: key,
          timeoutMs: s.phase === "debate" ? 90000 : 60000,
          onExpire: (s.phase === "vote" ? options.at(-1) : options[0]).decision,
        },
      },
    ];
  }
  function plurality(ballots, tie) {
    var counts = {};
    var high = 0;
    for (var b of ballots) {
      if (!b.target) continue;
      counts[b.target] = (counts[b.target] || 0) + 1;
      high = Math.max(high, counts[b.target]);
    }
    var top = Object.keys(counts).filter(function (k) {
      return counts[k] === high;
    });
    return top.length === 1 ? Number(top[0]) : tie;
  }
  function dawn(s) {
    var wolves = pack(s);
    var prey = plurality(
      wolves.map(function (w) {
        return order(s, w);
      }),
      order(s, leader(s)).target,
    );
    var guarded = false;
    for (var p of living(s)) {
      var target = order(s, p).target;
      var note = { round: s.round, target: target };
      if (p.role === "Doctor") guarded = target === prey;
      if (p.role === "Wolf") {
        note.prey = prey;
        // The last hunt may trigger dawn. Keep its note for teammates who were alive then.
        if (wolves.length > 1) note.pack = marks(s);
      }
      if (p.role === "Seer")
        note.finding =
          s.players[target - 1].role === "Wolf" ? "Wolf" : "Village";
      p.notes.push(note);
    }
    var lost = guarded ? null : prey;
    if (lost) s.players[lost - 1].alive = false;
    s.history.push({ round: s.round, night: lost });
    s.phase = "debate";
  }
  function verdict(s) {
    var votes = living(s).map(function (p) {
      return { from: p.seat, target: order(s, p).target ?? null };
    });
    var out = plurality(votes, null);
    if (out) s.players[out - 1].alive = false;
    var day = s.history.at(-1);
    day.votes = votes;
    day.lynched = out;
    s.quiet = day.night || out ? 0 : s.quiet + 1;
    s.phase = "night";
  }
  function done(s) {
    var n = pack(s).length;
    return !n || 2 * n >= living(s).length || s.quiet >= 3;
  }
  function apply(state, id, d) {
    var player = actor(state, id);
    if (!accepts(state, player, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    s.serial++;
    s.orders[player.seat - 1] = { ...d };
    if (d.type === "speak")
      s.statements.push({ from: player.seat, text: d.text.trim() });
    if (
      living(s).some(function (p) {
        return !order(s, p);
      })
    )
      return s;
    if (s.phase === "night") dawn(s);
    else if (s.phase === "debate") s.phase = "vote";
    else verdict(s);
    s.orders.fill(null);
    if (done(s)) s.phase = "over";
    else if (s.phase === "night") {
      s.round++;
      s.statements = [];
    }
    return s;
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    if (s.quiet >= 3)
      return {
        type: "draw",
        summary: "Three nights and days passed without a death.",
      };
    var wolves = pack(s).length > 0;
    return {
      type: "winners",
      playerIds: s.players
        .filter(function (p) {
          return (p.role === "Wolf") === wolves;
        })
        .map(function (p) {
          return p.id;
        }),
      summary: wolves
        ? "The wolves took the village."
        : "The village caught every wolf.",
    };
  }
  function project(s, id) {
    var p = actor(s, id);
    var spectator = id === null;
    var wolf = p?.role === "Wolf";
    var board = s.players.map(function (other) {
      var known =
        spectator ||
        s.phase === "over" ||
        !other.alive ||
        other === p ||
        (wolf && other.role === "Wolf");
      return {
        seat: other.seat,
        name: other.name,
        alive: other.alive,
        ...(known ? { role: other.role } : {}),
        ...(spectator ? { order: order(s, other), notes: other.notes } : {}),
      };
    });
    var personal = p ? order(s, p) : null;
    var v = {
      me: p?.seat ?? null,
      privateRole: p?.role ?? null,
      round: s.round,
      phase: s.phase,
      players: board,
      history: s.history,
      statements: s.statements,
      quiet: s.quiet,
      wolvesLeft: pack(s).length,
      notes: p?.notes ?? [],
      mine: personal,
    };
    if (
      (spectator || (wolf && p.alive)) &&
      s.phase === "night" &&
      pack(s).length > 1
    ) {
      v.leader = leader(s).seat;
      v.packMarks = marks(s);
    }
    var players = board.map(function (row, i) {
      return Object.assign({ id: s.players[i].id }, row);
    });
    return { view: { ...v, serial: s.serial, players: players }, agentView: v };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    opportunities: opportunities,
    project: project,
    outcome: outcome,
    validate: function (s, id, d) {
      return accepts(s, actor(s, id), d)
        ? { ok: true }
        : {
            ok: false,
            code: "invalid_choice",
            error: "Check your target or statement and choose again.",
          };
    },
  };
})();
export default GameLogic;
