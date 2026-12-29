var GameLogic = (function () {
  var suspects = ["Vale", "Zola", "Finch", "Niko", "Uma"];
  var tools = ["Lens", "Magnet", "Key", "Drill", "Wax"];
  var cars = ["Mail", "Salon", "Diner", "Berth", "Vault"];
  var dawn = 8;

  function setup(ctx) {
    var solution = {
      suspect: ctx.random.pick(suspects),
      tool: ctx.random.pick(tools),
      car: ctx.random.pick(cars),
    };
    var deck = ctx.random.shuffle(
      suspects.concat(tools, cars).filter(function (card) {
        return !Object.values(solution).includes(card);
      }),
    );
    var lights = ctx.random.shuffle(cars);
    return {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Detective" };
      }),
      solution: solution,
      lights: lights.concat(lights.slice(0, dawn - 1 - lights.length)),
      hands: ctx.players.map(function (_, seat) {
        return deck.filter(function (_card, i) {
          return i % ctx.players.length === seat;
        });
      }),
      positions: ctx.players.map(function () {
        return cars[2];
      }),
      locked: ctx.players.map(function () {
        return null;
      }),
      missed: ctx.players.map(function () {
        return false;
      }),
      history: [],
      serial: 0,
      round: 1,
      phase: "investigate",
    };
  }
  function seatOf(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function evidence(s, i) {
    return s.history
      .filter(function (r) {
        return r.seat === i && r.shown;
      })
      .map(function (r) {
        return r.shown;
      });
  }
  function choices(s, i) {
    if (i < 0 || s.phase === "over" || s.locked[i]) return [];
    var excluded = s.hands[i].concat(evidence(s, i));
    function firstOpen(names) {
      return names.find(function (name) {
        return !excluded.includes(name);
      });
    }
    function option(type, label, destinations) {
      return {
        decision: {
          type: type,
          round: s.round,
          suspect: firstOpen(suspects),
          tool: firstOpen(tools),
          // The central Diner is reachable from either end. From there
          // every untested car is in range on the next round.
          car: firstOpen(destinations) || cars[2],
        },
        label: label,
        required: true,
        schema: {
          fields: {
            suspect: { kind: "enum", values: suspects },
            tool: { kind: "enum", values: tools },
            car: { kind: "enum", values: destinations },
          },
        },
      };
    }
    var options = [];
    if (s.round < dawn) {
      var at = cars.indexOf(s.positions[i]);
      options.push(
        option(
          "investigate",
          "Investigate",
          cars.filter(function (_, k) {
            return Math.abs(k - at) <= 2;
          }),
        ),
      );
    }
    if (s.round === dawn || (s.round > 1 && !s.missed[i]))
      options.push(option("accuse", "Accuse", cars));
    return options;
  }
  function accepts(s, id, d) {
    if (!d || typeof d !== "object" || Array.isArray(d) || d.round !== s.round)
      return false;
    return choices(s, seatOf(s, id)).some(function (option) {
      return (
        option.decision.type === d.type &&
        Object.keys(d).length === 5 &&
        Object.entries(option.schema.fields).every(function (entry) {
          return entry[1].values.includes(d[entry[0]]);
        })
      );
    });
  }
  function hits(s, d) {
    return (
      Number(d.suspect === s.solution.suspect) +
      Number(d.tool === s.solution.tool) +
      Number(d.car === s.solution.car)
    );
  }
  function investigate(s, seat, d) {
    var previous = evidence(s, seat);
    var report = {
      seat: seat,
      order: d,
      responder: null,
      shown: null,
      matches: d.car === s.lights[s.round - 1] ? hits(s, d) : null,
    };
    for (var n = 1; n < s.players.length; n++) {
      var other = (seat + n) % s.players.length;
      var matches = s.hands[other].filter(function (card) {
        return card === d.suspect || card === d.tool || card === d.car;
      });
      if (matches.length) {
        report.responder = other;
        report.shown =
          matches.find(function (card) {
            return !previous.includes(card);
          }) || matches[0];
        break;
      }
    }
    return report;
  }
  function apply(state, id, d) {
    if (!accepts(state, id, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    s.locked[seatOf(s, id)] = {
      type: d.type,
      round: d.round,
      suspect: d.suspect,
      tool: d.tool,
      car: d.car,
    };
    s.serial++;
    if (!s.locked.every(Boolean)) return s;
    // Resolve in seat order so network order never gives an advantage.
    var solved = false;
    s.locked.forEach(function (order, seat) {
      if (order.type === "accuse") {
        s.missed[seat] = hits(s, order) !== 3;
        if (!s.missed[seat]) solved = true;
        s.history.push({ seat: seat, order: order, responder: null });
      } else {
        s.positions[seat] = order.car;
        s.history.push(investigate(s, seat, order));
      }
    });
    s.locked.fill(null);
    if (solved || s.round === dawn) s.phase = "over";
    else if (++s.round === dawn) s.phase = "final";
    return s;
  }
  function agentView(v) {
    return {
      phase: v.phase,
      round: v.round,
      dawn: v.dawn,
      me: v.me,
      seats: v.players.map(function (p, i) {
        return {
          name: p.name,
          car: v.positions[i],
          missed: v.missed[i],
          sealed: v.sealed[i],
        };
      }),
      suspects: v.suspects,
      tools: v.tools,
      cars: v.cars,
      lit: v.lit,
      hand: v.hand,
      shown: v.shown,
      myOrder: v.myOrder,
      reports: v.reports.map(function (r) {
        var d = r.order;
        var text = [
          d.round,
          r.seat,
          d.type,
          d.suspect,
          d.tool,
          d.car,
          r.responder ?? "-",
        ].join(" ");
        if (r.shown) text += " shown=" + r.shown;
        if (r.matches != null) text += " correct=" + r.matches;
        return text;
      }),
      solution: v.solution,
    };
  }
  function project(s, id) {
    var i = seatOf(s, id);
    var view = {
      phase: s.phase,
      serial: s.serial,
      players: s.players,
      me: i,
      round: s.round,
      dawn: dawn,
      positions: s.positions,
      missed: s.missed,
      sealed: s.locked.map(Boolean),
      lit: s.lights[s.round - 1] || null,
      suspects: suspects,
      tools: tools,
      cars: cars,
      hand: i < 0 ? [] : s.hands[i],
      shown: evidence(s, i),
      myOrder: i < 0 ? null : s.locked[i],
      reports: s.history.map(function (r) {
        if (id === null || r.seat === i) return r;
        return { seat: r.seat, order: r.order, responder: r.responder };
      }),
      solution: id === null || s.phase === "over" ? s.solution : null,
    };
    if (id === null) {
      var rows = [
        [
          "Solution",
          [s.solution.suspect, s.solution.tool, s.solution.car].join(" · "),
        ],
      ];
      s.players.forEach(function (p, k) {
        var d = s.locked[k];
        var order = d
          ? " · " + d.type + " " + [d.suspect, d.tool, d.car].join(" / ")
          : "";
        rows.push([p.name, s.hands[k].join(" · ") + order]);
      });
      s.history.forEach(function (r) {
        if (!r.shown && r.matches == null) return;
        rows.push([
          "Round " + r.order.round + " · " + s.players[r.seat].name,
          (r.shown || "No card") +
            (r.matches == null ? "" : " · " + r.matches + " correct"),
        ]);
      });
      var spectator = { title: "Case file", rows };
      return {
        view: { ...view, spectator },
        agentView: { ...agentView(view), spectator },
      };
    }
    return { view: view, agentView: agentView(view) };
  }
  function opportunities(s, id) {
    var i = seatOf(s, id);
    if (i < 0 || s.phase === "over") return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    var options = choices(s, i);
    if (!options.length)
      return [
        {
          id: "wait",
          kind: "wait",
          prompt: "Sealed. Waiting for the other detectives.",
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var key = "case-" + s.round + "-" + i;
    return [
      {
        id: key,
        kind: "turn",
        chat: chat,
        prompt:
          s.phase === "final"
            ? "Dawn. Make your final accusation."
            : "Test a suspect, tool and reachable car. " +
              s.lights[s.round - 1] +
              " gives a private match count." +
              (options.length > 1 ? " Or accuse in any car." : ""),
        decision: { type: "choose", options: options },
        deadline: { id: key, timeoutMs: 90000, onExpire: options[0].decision },
      },
    ];
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var ids = s.history
      .filter(function (r) {
        return r.order.type === "accuse" && hits(s, r.order) === 3;
      })
      .map(function (r) {
        return s.players[r.seat].id;
      });
    var summary =
      s.solution.suspect +
      " used the " +
      s.solution.tool +
      " in " +
      s.solution.car +
      ".";
    return ids.length
      ? { type: "winners", playerIds: ids, summary: summary }
      : { type: "draw", summary: "The thief escaped. " + summary };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    project: project,
    opportunities: opportunities,
    outcome: outcome,
    validate: function (s, id, d) {
      return accepts(s, id, d)
        ? { ok: true }
        : {
            ok: false,
            code: "invalid_theory",
            error: "Choose an available suspect, tool and car for this round.",
          };
    },
  };
})();
export default GameLogic;
