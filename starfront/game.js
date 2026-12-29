var GameLogic = (function () {
  var names = [
    "Kite",
    "Lune",
    "Vela",
    "Rhea",
    "Mira",
    "Halo",
    "Juno",
    "Mars",
    "Opal",
    "Eris",
    "Teth",
    "Iris",
  ];
  var goal = 8;
  var rounds = 6;

  // Clockwise sectors. Each has two docks on the rim and a relay facing Nova.
  function galaxy(count) {
    var sectors = count === 3 ? 3 : 4;
    var center = 3 * sectors;
    var map = Array.from({ length: center + 1 }, function (_, id) {
      var sector = Math.floor(id / 3);
      var relay = id % 3 === 2;
      var seat = count === 2 ? sector / 2 : sector;
      var owner = id === center || relay || !Number.isInteger(seat) ? -1 : seat;
      return {
        id: id,
        name: id === center ? "Nova" : names[id],
        kind: id === center ? "core" : relay ? "relay" : "dock",
        owner: owner,
        ships: id === center || owner >= 0 ? 3 : 2,
        links: [],
      };
    });
    function lane(a, b) {
      map[a].links.push(b);
      map[b].links.push(a);
    }
    for (var i = 0; i < center; i += 3) {
      lane(i, i + 1);
      lane(i, i + 2);
      lane(i + 1, i + 2);
      lane(i + 2, center);
      lane(i + 1, (i + 3) % center);
    }
    return map;
  }
  function setup(ctx) {
    var players = ctx.players.map(function (p) {
      return { id: p.id, name: p.name || "Commander", signal: 0 };
    });
    return {
      players: players,
      worlds: galaxy(players.length),
      serial: 0,
      round: 1,
      seat: 0,
      phase: "deploy",
      strikes: 2,
      history: [],
      battle: null,
      dice: Array.from({ length: rounds * players.length * 2 }, function () {
        return [ctx.random.integer(1, 6), ctx.random.integer(1, 6)];
      }),
    };
  }
  function holdings(s, seat) {
    return s.worlds.filter(function (w) {
      return w.owner === seat;
    });
  }
  function network(s, root) {
    var found = [root];
    for (var i = 0; i < found.length; i++) {
      found[i].links.forEach(function (id) {
        var w = s.worlds[id];
        if (w.owner === root.owner && !found.includes(w)) found.push(w);
      });
    }
    return found;
  }
  function supply(s, seat) {
    return (
      3 +
      holdings(s, seat).filter(function (w) {
        return (
          w.kind === "dock" &&
          w.id % 3 === 0 &&
          s.worlds[w.id + 1].owner === seat
        );
      }).length
    );
  }
  function income(s, seat) {
    var owned = holdings(s, seat);
    var linked = owned.some(function (w) {
      return (
        w.kind === "relay" &&
        network(s, w).some(function (t) {
          return t !== w && t.kind === "relay";
        })
      );
    });
    return (
      owned.filter(function (w) {
        return w.kind !== "dock";
      }).length + Number(linked)
    );
  }
  function stats(s, seat) {
    var owned = holdings(s, seat);
    return {
      worlds: owned.length,
      ships: owned.reduce(function (sum, w) {
        return sum + w.ships;
      }, 0),
      supply: owned.length ? supply(s, seat) : 0,
      income: income(s, seat),
    };
  }
  function donors(s, w) {
    return network(s, w).filter(function (src) {
      return src !== w && src.ships > 1;
    });
  }
  function power(s, src, dst) {
    var flank = dst.links.some(function (id) {
      return id !== src.id && s.worlds[id].owner === src.owner;
    });
    return {
      attack: Math.min(5, src.ships - 1) + Number(flank),
      defense: Math.min(5, dst.ships),
      flank: flank,
    };
  }
  function chance(mod) {
    var wins = 0;
    for (var roll = 1; roll <= 6; roll++)
      wins += Math.max(0, Math.min(6, roll + mod.attack - mod.defense - 1));
    return Math.round((100 * wins) / 36);
  }
  function routes(s) {
    return holdings(s, s.seat).flatMap(function (src) {
      if (src.ships < 2) return [];
      return src.links.flatMap(function (to) {
        var dst = s.worlds[to];
        if (dst.owner === s.seat) return [];
        // Seats play clockwise. A lucky opening raid cannot remove an unplayed seat.
        if (
          s.round === 1 &&
          dst.owner > s.seat &&
          holdings(s, dst.owner).length === 1
        )
          return [];
        var mod = power(s, src, dst);
        return [
          {
            decision: { type: "strike", from: src.id, to: to },
            label:
              src.name +
              " → " +
              dst.name +
              " · " +
              chance(mod) +
              "%" +
              (mod.flank ? " flank" : ""),
          },
        ];
      });
    });
  }
  function choices(s) {
    var options = [];
    var own = holdings(s, s.seat);
    if (s.phase === "deploy") {
      var n = supply(s, s.seat);
      own.forEach(function (w) {
        options.push({
          decision: { type: "deploy", to: w.id },
          label: w.name + " +" + n,
        });
      });
    } else if (s.phase === "strike") {
      options = routes(s);
      options.push({
        decision: { type: "stand_down" },
        label: "Go to fortification",
      });
    } else if (s.phase === "fortify") {
      own.forEach(function (w) {
        var sources = donors(s, w);
        if (sources.length)
          options.push({
            decision: { type: "fortify", to: w.id },
            label:
              w.name +
              " +" +
              sources.length +
              " from " +
              sources
                .map(function (src) {
                  return src.name;
                })
                .join(", "),
          });
      });
      options.push({ decision: { type: "hold" }, label: "Hold positions" });
    }
    options.forEach(function (o) {
      o.decision.serial = s.serial;
    });
    return options;
  }
  function seatFor(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function legal(s, id, d) {
    if (
      !d ||
      seatFor(s, id) !== s.seat ||
      s.phase === "over" ||
      d.serial !== s.serial
    )
      return false;
    return choices(s).some(function (o) {
      var keys = Object.keys(o.decision);
      return (
        keys.length === Object.keys(d).length &&
        keys.every(function (k) {
          return d[k] === o.decision[k];
        })
      );
    });
  }
  function log(s, event) {
    s.history.push(Object.assign({ seat: s.seat, round: s.round }, event));
    s.history = s.history.slice(-5);
  }
  function fight(s, src, dst) {
    var mod = power(s, src, dst);
    var roll = s.dice.shift();
    var won = roll[0] + mod.attack > roll[1] + mod.defense;
    var committed = src.ships - 1;
    var defenders = dst.ships;
    var winner = won ? committed : defenders;
    var routed = won ? defenders : committed;
    var left = Math.max(1, winner - Math.ceil(routed / 2));
    var report = {
      type: "strike",
      serial: s.serial,
      from: src.id,
      to: dst.id,
      attacker: src.owner,
      defender: dst.owner,
      dice: roll,
      mod: mod,
      won: won,
      attackLoss: won ? committed - left : committed,
      defenseLoss: won ? defenders : defenders - left,
    };
    src.ships = 1;
    dst.ships = left;
    if (won) dst.owner = src.owner;
    s.battle = report;
    log(s, report);
    s.strikes--;
  }
  function survivors(s) {
    return s.players
      .map(function (_, i) {
        return i;
      })
      .filter(function (i) {
        return holdings(s, i).length > 0;
      });
  }
  function endTurn(s, move) {
    var gained = income(s, s.seat);
    s.players[s.seat].signal += gained;
    log(s, Object.assign({ gained: gained }, move));
    var alive = survivors(s);
    var next = alive.find(function (seat) {
      return seat > s.seat;
    });
    if (next === undefined) {
      if (
        s.round >= rounds ||
        alive.some(function (i) {
          return s.players[i].signal >= goal;
        })
      ) {
        s.phase = "over";
        return;
      }
      s.round++;
      next = alive[0];
    }
    s.seat = next;
    s.phase = "deploy";
    s.strikes = 2;
  }
  function apply(state, id, d) {
    if (!legal(state, id, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    s.serial++;
    var dst = s.worlds[d.to];
    if (d.type === "deploy") {
      var n = supply(s, s.seat);
      dst.ships += n;
      log(s, { type: "deploy", to: dst.id, count: n });
      s.phase = "strike";
    } else if (d.type === "strike") {
      fight(s, s.worlds[d.from], dst);
      if (survivors(s).length === 1) {
        s.phase = "over";
        return s;
      }
    } else if (d.type === "stand_down") {
      s.strikes = 0;
    } else if (d.type === "fortify") {
      var sources = donors(s, dst);
      sources.forEach(function (w) {
        w.ships--;
      });
      dst.ships += sources.length;
      endTurn(s, {
        type: "fortify",
        to: dst.id,
        from: sources.map(function (w) {
          return w.id;
        }),
      });
      return s;
    } else {
      endTurn(s, { type: "hold" });
      return s;
    }
    if (!s.strikes || !routes(s).length) {
      s.phase = "fortify";
      if (choices(s).length === 1) endTurn(s, { type: "hold" });
    }
    return s;
  }
  function opportunities(s, id) {
    var i = seatFor(s, id);
    if (i < 0 || s.phase === "over") return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (i !== s.seat)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          chat: chat,
          prompt:
            (holdings(s, i).length ? "" : "Fleet lost. ") +
            "Seat " +
            s.seat +
            " in " +
            s.phase +
            " phase.",
        },
      ];
    var opts = choices(s);
    var key = "signal-" + s.serial;
    var prompt = {
      deploy: "Deploy " + supply(s, i) + " ships to one world.",
      strike:
        s.strikes +
        (s.strikes === 1 ? " strike" : " strikes") +
        " left. Pick a lane or stand down. Odds include flanking.",
      fortify:
        "Pull one ship from each listed world or hold. Bank " +
        income(s, i) +
        " signal.",
    };
    return [
      {
        id: key,
        kind: "turn",
        prompt: prompt[s.phase],
        decision: { type: "choose", options: opts },
        deadline: {
          id: key,
          timeoutMs: 60000,
          onExpire: opts[s.phase === "deploy" ? 0 : opts.length - 1].decision,
        },
        chat: chat,
      },
    ];
  }
  function project(s, id) {
    var me = seatFor(s, id);
    var players = s.players.map(function (p, i) {
      return Object.assign({}, p, stats(s, i));
    });
    var common = {
      me: me,
      phase: s.phase,
      round: s.round,
      rounds: rounds,
      goal: goal,
      strikes: s.strikes,
      battle: s.battle,
    };
    return {
      view: Object.assign({}, common, {
        serial: s.serial,
        players: players,
        worlds: s.worlds,
        history: s.history,
      }),
      agentView: Object.assign({}, common, {
        seats: players.map(function (p) {
          return [p.name, p.signal, p.income, p.supply, p.worlds, p.ships];
        }),
        map: s.worlds.map(function (w) {
          return (
            w.id +
            " " +
            w.name +
            " " +
            w.kind +
            " " +
            (w.owner < 0 ? "-" : w.owner) +
            "/" +
            w.ships +
            " > " +
            w.links.join(",")
          );
        }),
        recent: s.history.map(function (h) {
          var dst = s.worlds[h.to];
          var verb =
            h.type === "strike"
              ? s.worlds[h.from].name +
                (h.won ? " took " : " failed at ") +
                dst.name
              : h.type === "hold"
                ? "held"
                : h.type + " " + dst.name + " +" + (h.count || h.from.length);
          return (
            h.seat +
            " " +
            verb +
            (h.gained !== undefined ? " banked " + h.gained : "")
          );
        }),
      }),
    };
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var leaders = survivors(s);
    var peak = Math.max(
      ...leaders.map(function (i) {
        return s.players[i].signal;
      }),
    );
    leaders = leaders.filter(function (i) {
      return s.players[i].signal === peak;
    });
    var size = Math.max(
      ...leaders.map(function (i) {
        return holdings(s, i).length;
      }),
    );
    leaders = leaders.filter(function (i) {
      return holdings(s, i).length === size;
    });
    return {
      type: "winners",
      playerIds: leaders.map(function (i) {
        return s.players[i].id;
      }),
      summary:
        survivors(s).length === 1
          ? "Last fleet standing"
          : peak + " signal · " + size + " worlds",
    };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    opportunities: opportunities,
    apply: apply,
    project: project,
    outcome: outcome,
  };
})();
export default GameLogic;
