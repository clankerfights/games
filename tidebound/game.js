var GameLogic = (function () {
  var goods = ["wood", "fish", "opal"];
  var stars = { sea: 0, exchange: 0, mooring: 0, outpost: 2, beacon: 4 };
  var prices = { link: [1, 0, 0], build: [0, 1, 1], upgrade: [1, 0, 2] };
  var orders = [
    [2, 2, 0],
    [0, 2, 2],
    [2, 0, 2],
  ];
  var letters = "ABCDEFGHIJKLMNOPQRS";
  var coast = [0, 1, 2, 6, 11, 15, 18, 17, 16, 12, 7, 3];
  var rows = [3, 4, 5, 4, 3];
  var target = 16;
  var limit = 12;

  function seat(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function ports(t, i) {
    return t.owner === i && stars[t.level] > 0;
  }
  function chart(random) {
    var bag = random.shuffle(
      goods.flatMap(function (g) {
        return [1, 2, 3, 4, 5, 6].map(function (d) {
          return { good: g, die: d };
        });
      }),
    );
    var tiles = [];
    rows.forEach(function (n, y) {
      for (var k = 0; k < n; k++) {
        var x = 5 - n + 2 * k;
        var id = letters[tiles.length];
        var center = id === "J";
        tiles.push(
          Object.assign(
            {
              id: id,
              x: x,
              y: y,
              owner: -1,
              parent: null,
              level: center ? "exchange" : "sea",
            },
            center ? { good: null, die: 0 } : bag.pop(),
          ),
        );
      }
    });
    tiles.forEach(function (a) {
      a.near = tiles.flatMap(function (b, j) {
        var dx = Math.abs(a.x - b.x),
          dy = Math.abs(a.y - b.y);
        return (dy === 0 && dx === 2) || (dy === 1 && dx === 1) ? [j] : [];
      });
    });
    return tiles;
  }
  function rate(s, i) {
    return s.tiles[9].near.some(function (j) {
      return ports(s.tiles[j], i);
    })
      ? 1
      : 2;
  }
  function score(s, i) {
    return (
      s.shipments[i] * 3 +
      s.tiles.reduce(function (sum, t) {
        return sum + (t.owner === i ? stars[t.level] : 0);
      }, 0)
    );
  }
  function log(s, message) {
    s.history.unshift(message);
    s.history.length = Math.min(s.history.length, 5);
  }
  function income(s) {
    s.dice = s.tides[s.round - 1];
    s.receipts = s.players.map(function (_, i) {
      var delta = [0, 0, 0];
      s.tiles.forEach(function (t) {
        if (!t.good) return;
        if (
          !ports(t, i) &&
          !t.near.some(function (j) {
            var b = s.tiles[j];
            return b.owner === i && b.level === "beacon";
          })
        )
          return;
        var g = goods.indexOf(t.good);
        s.dice.forEach(function (face) {
          if (face === t.die) {
            delta[g]++;
            s.stock[i][g]++;
          }
        });
      });
      return delta;
    });
  }
  function setup(ctx) {
    var offset = ctx.random.integer(0, 11);
    var s = {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Captain" };
      }),
      tiles: chart(ctx.random),
      stock: ctx.players.map(function () {
        return [2, 2, 2];
      }),
      shipments: ctx.players.map(function () {
        return 0;
      }),
      serial: 0,
      turn: 0,
      round: 1,
      seat: 0,
      steps: 2,
      event: "start",
      island: null,
      phase: "sail",
      history: [],
      offer: null,
      give: null,
      traded: false,
      order: ctx.random.integer(0, 2),
      tides: Array.from({ length: limit }, function () {
        return [ctx.random.integer(1, 6), ctx.random.integer(1, 6)];
      }),
    };
    s.players.forEach(function (_, i) {
      var tile = s.tiles[coast[(offset + (12 * i) / s.players.length) % 12]];
      tile.owner = i;
      tile.level = "outpost";
    });
    income(s);
    return s;
  }
  function finishAction(s) {
    if (--s.steps > 0) return;
    var n = s.players.length;
    if (++s.turn === n) {
      if (
        s.round === limit ||
        s.players.some(function (_, i) {
          return score(s, i) >= target;
        })
      ) {
        s.phase = "over";
        return;
      }
      s.turn = 0;
      s.round++;
      income(s);
    }
    s.seat = (s.round - 1 + s.turn) % n;
    s.steps = 2;
    s.traded = false;
  }
  function canPay(stock, cost) {
    return cost.every(function (q, k) {
      return q <= stock[k];
    });
  }
  function pay(stock, cost) {
    cost.forEach(function (q, k) {
      stock[k] -= q;
    });
  }
  function cargo(amounts) {
    return amounts
      .map(function (q, k) {
        return q ? q + goods[k][0].toUpperCase() : "";
      })
      .filter(Boolean)
      .join(" ");
  }
  function anchor(s, t, i) {
    return t.near.find(function (j) {
      return ports(s.tiles[j], i);
    });
  }
  function actor(s) {
    return s.phase === "response" ? s.offer.to : s.seat;
  }
  function choices(s, i) {
    if (i < 0 || s.phase === "over" || i !== actor(s)) return [];
    var stock = s.stock[i],
      out = [];
    function add(type, label, fields) {
      out.push({
        decision: Object.assign({ type: type, step: s.serial }, fields),
        label: label,
      });
    }
    if (s.phase === "response") {
      add("decline", "Decline");
      if (stock[goods.indexOf(s.offer.want)] > 0) add("accept", "Accept");
    } else if (s.phase === "market") {
      add("cancel", "Cancel barter");
      goods.forEach(function (want) {
        if (want === s.give) return;
        if (stock[goods.indexOf(s.give)] >= rate(s, i))
          add("swap", "Exchange · " + rate(s, i) + " for 1 " + want, {
            want: want,
          });
        s.players.forEach(function (_, k) {
          if (k !== i)
            add("ask", "Seat " + (k + 1) + " · 1 " + want, {
              want: want,
              seat: k + 1,
            });
        });
      });
    } else {
      goods.forEach(function (g) {
        add("gather", "+2 " + g, { good: g });
      });
      s.tiles.forEach(function (t) {
        var type;
        if (t.level === "sea" && anchor(s, t, i) !== undefined) type = "link";
        else if (t.owner === i && t.level === "mooring") type = "build";
        else if (t.owner === i && t.level === "outpost") type = "upgrade";
        if (type && canPay(stock, prices[type])) {
          var name = { link: "Link", build: "Outpost", upgrade: "Beacon" }[
            type
          ];
          add(type, name + " " + t.id + " · " + t.good + " " + t.die, {
            island: t.id,
          });
        }
      });
      if (canPay(stock, orders[s.order]))
        add("ship", "Ship " + cargo(orders[s.order]) + " · +3");
      if (!s.traded)
        goods.forEach(function (g, j) {
          if (stock[j]) add("barter", "Offer " + g, { give: g });
        });
    }
    return out;
  }
  function accepts(s, i, d) {
    return (
      d &&
      typeof d === "object" &&
      choices(s, i).some(function (o) {
        var keys = Object.keys(o.decision);
        return (
          keys.length === Object.keys(d).length &&
          keys.every(function (k) {
            return d[k] === o.decision[k];
          })
        );
      })
    );
  }
  function trade(s, d) {
    if (d.type === "barter") {
      s.traded = true;
      s.give = d.give;
      s.phase = "market";
      return;
    }
    if (d.type === "ask") {
      s.offer = { from: s.seat, to: d.seat - 1, give: s.give, want: d.want };
      s.phase = "response";
      return;
    }
    var stock = s.stock[s.seat];
    var give = goods.indexOf(s.give);
    var who = "Seat " + (s.seat + 1);
    if (d.type === "swap") {
      stock[give] -= rate(s, s.seat);
      stock[goods.indexOf(d.want)]++;
      log(s, who + " traded at the Exchange");
    } else if (d.type === "accept") {
      var want = goods.indexOf(s.offer.want);
      var other = s.stock[s.offer.to];
      other[want]--;
      other[give]++;
      stock[give]--;
      stock[want]++;
      log(s, who + " traded with seat " + (s.offer.to + 1));
    } else if (d.type === "decline") {
      log(s, "Seat " + (s.offer.to + 1) + " declined a trade");
    }
    s.offer = null;
    s.give = null;
    s.phase = "sail";
  }
  function apply(state, id, d) {
    var i = seat(state, id);
    if (!accepts(state, i, d)) return state;
    var s = JSON.parse(JSON.stringify(state)),
      stock = s.stock[i];
    var who = "Seat " + (i + 1) + " ";
    s.serial++;
    s.event = d.type;
    s.island = d.island || null;
    if (s.phase !== "sail" || d.type === "barter") {
      trade(s, d);
      return s;
    }
    if (d.type === "gather") {
      stock[goods.indexOf(d.good)] += 2;
      log(s, who + "gathered two goods");
    } else if (d.type === "ship") {
      pay(stock, orders[s.order]);
      s.shipments[i]++;
      log(s, who + "shipped " + cargo(orders[s.order]) + "  +3");
      s.order = (s.order + 1) % orders.length;
    } else {
      var t = s.tiles[letters.indexOf(d.island)];
      pay(stock, prices[d.type]);
      if (d.type === "link") {
        t.parent = s.tiles[anchor(s, t, i)].id;
        t.level = "mooring";
        t.owner = i;
        stock[goods.indexOf(t.good)]++;
        log(s, who + "linked " + t.parent + " to " + t.id);
      } else {
        t.level = d.type === "build" ? "outpost" : "beacon";
        log(
          s,
          who +
            "built " +
            (t.level === "outpost" ? "an " : "a ") +
            t.level +
            " at " +
            t.id +
            "  +2",
        );
      }
    }
    finishAction(s);
    return s;
  }
  function prompt(s, i) {
    if (i !== actor(s))
      return (
        "Waiting for seat " +
        (actor(s) + 1) +
        (s.phase === "response" ? " to answer a trade." : " to play.")
      );
    if (s.phase === "market")
      return "Giving " + s.give + ". Choose a partner and what to receive.";
    if (s.phase === "response")
      return (
        "Seat " +
        (s.seat + 1) +
        " offers 1 " +
        s.give +
        " for 1 " +
        s.offer.want +
        "."
      );
    return (
      s.steps +
      " action" +
      (s.steps === 1 ? "" : "s") +
      " left. Link, build, upgrade, gather, ship or barter."
    );
  }
  function opportunities(s, id) {
    var i = seat(s, id);
    if (i < 0 || s.phase === "over") return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    var options = choices(s, i);
    if (!options.length)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          prompt: prompt(s, i),
          chat: chat,
        },
      ];
    var stock = s.stock[i];
    var fallback =
      s.phase === "sail" ? stock.indexOf(Math.min.apply(null, stock)) : 0;
    var key = "tide-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        decision: { type: "choose", options: options },
        prompt: prompt(s, i),
        chat: chat,
        deadline: {
          id: key,
          timeoutMs: 60000,
          onExpire: options[fallback].decision,
        },
      },
    ];
  }
  function poll(v) {
    var board = rows.map(function (_, r) {
      return v.tiles
        .filter(function (t) {
          return t.y === r;
        })
        .map(function (t) {
          if (t.level === "exchange") return "J";
          var kind = { mooring: "M", outpost: "P", beacon: "B" };
          return (
            t.id +
            t.good[0].toUpperCase() +
            t.die +
            (t.owner < 0 ? "" : ":" + (t.owner + 1) + kind[t.level])
          );
        })
        .join(" ");
    });
    return {
      me: v.me < 0 ? null : v.me + 1,
      round: v.round,
      phase: v.phase,
      dice: v.dice,
      actionsLeft: v.steps,
      barterUsed: v.traded,
      chart: board,
      seats: v.players.map(function (p, i) {
        return {
          seat: i + 1,
          name: p.name,
          stars: v.scores[i],
          goods: v.counts[i],
          shipped: v.shipments[i],
        };
      }),
      stock: cargo(v.stock) || "empty",
      tideGain: cargo(v.receipt) || "none",
      exchangeCost: v.rate,
      order: cargo(v.order),
      next: cargo(v.next),
      giving: v.give,
      offer: v.offer,
      log: v.history,
    };
  }
  function project(s, id) {
    var me = seat(s, id),
      o = s.offer;
    var v = {
      phase: s.phase,
      me: me,
      players: s.players,
      tiles: s.tiles,
      round: s.round,
      limit: limit,
      target: target,
      serial: s.serial,
      event: s.event,
      island: s.island,
      steps: s.steps,
      traded: s.traded,
      scores: s.players.map(function (_, i) {
        return score(s, i);
      }),
      counts: s.stock.map(function (hand) {
        return hand.reduce(function (a, b) {
          return a + b;
        }, 0);
      }),
      shipments: s.shipments,
      stock: s.stock[me] || [],
      receipt: s.receipts[me] || [],
      dice: s.dice,
      rate: me < 0 ? null : rate(s, me),
      order: orders[s.order],
      next: orders[(s.order + 1) % 3],
      history: s.history,
      give: id === null || me === s.seat ? s.give : null,
      offer:
        o && (id === null || me === o.to || me === o.from)
          ? { from: o.from + 1, to: o.to + 1, give: o.give, want: o.want }
          : null,
    };
    if (id === null) {
      var spectator = {
        title: "Cargo and trades",
        rows: s.players.map(function (p, k) {
          var stock = goods.map(function (g, j) {
            return s.stock[k][j] + " " + g;
          });
          var gain = cargo(s.receipts[k]);
          var offer =
            o && o.from === k
              ? " · Offers " +
                o.give +
                " for " +
                o.want +
                " from " +
                s.players[o.to].name
              : k === s.seat && s.give
                ? " · Offering " + s.give
                : "";
          return [
            p.name,
            stock.join(" · ") +
              (gain ? " · Gained " + gain : "") +
              " · Rate " +
              rate(s, k) +
              offer,
          ];
        }),
      };
      return {
        view: { ...v, spectator },
        agentView: { ...poll(v), spectator },
      };
    }
    return { view: v, agentView: poll(v) };
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var totals = s.players.map(function (_, i) {
      return score(s, i);
    });
    var high = Math.max.apply(null, totals);
    var winners = s.players
      .filter(function (_, i) {
        return totals[i] === high;
      })
      .map(function (p) {
        return p.id;
      });
    return {
      type: "winners",
      playerIds: winners,
      summary: "Tidebound · " + totals.join(" / ") + " stars",
    };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    opportunities: opportunities,
    project: project,
    outcome: outcome,
    validate: function (s, id, d) {
      return accepts(s, seat(s, id), d)
        ? { ok: true }
        : {
            ok: false,
            error: "Choose a current action.",
            code: "INVALID_MOVE",
          };
    },
  };
})();
export default GameLogic;
