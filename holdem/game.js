var GameLogic = (function () {
  var ranks = "23456789TJQKA";
  var levels = [20, 40, 60, 100, 160, 240];
  var limit = levels.length * 2;
  var streets = ["preflop", "flop", "turn", "river"];
  var categories = [
    "High card",
    "One pair",
    "Two pair",
    "Three of a kind",
    "Straight",
    "Flush",
    "Full house",
    "Four of a kind",
    "Straight flush",
  ];

  // Group by multiplicity, then by rank. Comparing five base-15 digits
  // keeps every kicker, including the fifth card of a flush.
  function five(cards) {
    var count = Array(15).fill(0);
    var values = cards.map(function (c) {
      var value = ranks.indexOf(c[0]) + 2;
      count[value]++;
      return value;
    });
    values = values.toSorted(function (a, b) {
      return count[b] - count[a] || b - a;
    });
    var flush = cards.every(function (c) {
      return c[1] === cards[0][1];
    });
    var group = count[values[0]];
    var wheel = values.join(",") === "14,5,4,3,2";
    var straight = group === 1 && (wheel || values[0] - values[4] === 4);
    if (wheel) values = [5, 4, 3, 2, 1];
    var category =
      straight && flush
        ? 8
        : group === 4
          ? 7
          : group === 3 && count[values[3]] === 2
            ? 6
            : flush
              ? 5
              : straight
                ? 4
                : group === 3
                  ? 3
                  : group === 2 && count[values[2]] === 2
                    ? 2
                    : group === 2
                      ? 1
                      : 0;
    return {
      score: values.reduce(function (n, value) {
        return n * 15 + value;
      }, category),
      name:
        category === 8 && values[0] === 14
          ? "Royal flush"
          : categories[category],
      cards: cards,
    };
  }

  function best(cards) {
    var result = null;
    function choose(start, held) {
      if (held.length === 5) {
        var hand = five(held);
        if (!result || hand.score > result.score) result = hand;
        return;
      }
      for (var i = start; i <= cards.length - (5 - held.length); i++)
        choose(i + 1, held.concat(cards[i]));
    }
    choose(0, []);
    return result;
  }

  function setup(ctx) {
    var deck = ["S", "H", "C", "D"].flatMap(function (suit) {
      return ranks.split("").map(function (rank) {
        return rank + suit;
      });
    });
    var s = {
      players: ctx.players.map(function (p, seat) {
        return { id: p.id, name: p.name || "Player", seat: seat, stack: 1000 };
      }),
      button: ctx.random.integer(0, ctx.players.length - 1),
      decks: Array.from({ length: limit }, function () {
        return ctx.random.shuffle(deck.slice());
      }),
      hand: 0,
      serial: 0,
      recap: null,
    };
    deal(s);
    return s;
  }

  function clockwise(s, after) {
    return s.players.slice(after + 1).concat(s.players.slice(0, after + 1));
  }
  function funded(p) {
    return p.stack > 0;
  }
  function live(p) {
    return !p.folded && !p.out;
  }
  function canBet(p) {
    return live(p) && funded(p);
  }
  function put(p, chips) {
    var amount = Math.min(chips, p.stack);
    p.bet += amount;
    p.paid += amount;
    p.stack -= amount;
    return amount;
  }

  function deal(s) {
    var count = s.players.filter(funded).length;
    // On entry to heads-up, move the big blind first to avoid a repeat.
    if (s.hand && count === 2) {
      s.bb = clockwise(s, s.bb).find(funded).seat;
      s.button = clockwise(s, s.bb).find(funded).seat;
    } else {
      if (s.hand) s.button = clockwise(s, s.button).find(funded).seat;
      var next = clockwise(s, s.button).filter(funded);
      s.bb = next[count === 2 ? 0 : 1].seat;
    }
    s.sb = count === 2 ? s.button : clockwise(s, s.button).find(funded).seat;
    s.blind = levels[Math.floor(s.hand / 2)];
    var deck = s.decks[s.hand++];
    s.phase = "preflop";
    s.board = [];
    s.history = [];
    s.last = null;
    s.result = null;
    s.target = s.increment = s.blind;
    s.players.forEach(function (p) {
      p.out = !funded(p);
      p.bet = p.paid = 0;
      p.folded = false;
      p.actedAt = null;
      p.hole = [];
    });
    clockwise(s, s.button)
      .filter(funded)
      .forEach(function (p, i) {
        p.hole = [deck[i], deck[count + i]];
      });
    var k = count * 2;
    s.runout = [
      deck[k + 1],
      deck[k + 2],
      deck[k + 3],
      deck[k + 5],
      deck[k + 7],
    ];
    put(s.players[s.sb], s.blind / 2);
    put(s.players[s.bb], s.blind);
    advance(s, s.bb);
  }

  function pot(s) {
    return s.players.reduce(function (sum, p) {
      return sum + p.paid;
    }, 0);
  }

  function settle(s, contenders) {
    var show = contenders.length > 1;
    if (show) s.board = s.runout;
    var scores = s.players.map(function (p) {
      return show && live(p) ? best(s.board.concat(p.hole)) : null;
    });
    var paid = s.players.map(function (p) {
      return p.paid;
    });
    var cuts = Array.from(new Set(paid))
      .filter(Boolean)
      .toSorted(function (a, b) {
        return a - b;
      });
    var pots = [],
      returned = 0;
    var wins = paid.map(function () {
      return 0;
    });
    var order = clockwise(s, s.button);
    // Each tier is funded by everyone reaching its cut, even folded seats.
    // A lone contributor gets uncalled chips back outside the pot.
    cuts.forEach(function (cut, i) {
      var donors = order.filter(function (p) {
        return p.paid >= cut;
      });
      var amount = (cut - (cuts[i - 1] || 0)) * donors.length;
      if (donors.length === 1) {
        donors[0].stack += amount;
        returned = amount;
        return;
      }
      var eligible = donors.filter(live);
      var high = Math.max.apply(
        null,
        eligible.map(function (p) {
          return show ? scores[p.seat].score : 0;
        }),
      );
      var winners = eligible.filter(function (p) {
        return !show || scores[p.seat].score === high;
      });
      var seats = winners.map(function (p) {
        return p.seat;
      });
      var previous = pots[pots.length - 1];
      if (previous && previous.eligible === eligible.length)
        previous.amount += amount;
      else
        pots.push({
          amount: amount,
          eligible: eligible.length,
          winners: seats,
        });
    });
    // A folded player's contribution can change the number of donors
    // without creating a side pot. Split only after merging those tiers.
    pots.forEach(function (pool) {
      pool.winners.forEach(function (seat, n) {
        var count = pool.winners.length;
        var share =
          Math.floor(pool.amount / count) + (n < pool.amount % count ? 1 : 0);
        s.players[seat].stack += share;
        wins[seat] += share;
      });
    });
    s.result = {
      show: show,
      total: pot(s) - returned,
      returned: returned,
      pots: pots,
      wins: wins,
    };
    s.phase = "recap";
    s.actor = -1;
  }

  function advance(s, after) {
    var contenders = s.players.filter(live);
    var playing = contenders.filter(funded);
    if (contenders.length === 1 || !playing.length)
      return settle(s, contenders);
    if (playing.length === 1) {
      // There is no side action. This also handles a short forced blind.
      s.target = Math.max.apply(
        null,
        contenders.map(function (p) {
          return p.bet;
        }),
      );
      if (playing[0].bet >= s.target) return settle(s, contenders);
    }
    var next = clockwise(s, after).find(function (p) {
      return canBet(p) && (p.actedAt === null || p.bet < s.target);
    });
    if (next) {
      s.actor = next.seat;
      return;
    }
    if (s.phase === "river") return settle(s, contenders);
    s.phase = streets[streets.indexOf(s.phase) + 1];
    s.board = s.runout.slice(0, streets.indexOf(s.phase) + 2);
    s.target = 0;
    s.increment = s.blind;
    s.players.forEach(function (p) {
      p.actedAt = null;
      p.bet = 0;
    });
    s.actor = clockwise(s, s.button).find(canBet).seat;
  }

  function seatOf(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }

  function options(s, id) {
    if (s.phase === "over") return [];
    if (s.phase === "recap")
      return id === "__system__"
        ? [{ decision: { type: "continue", hand: s.hand }, label: "Continue" }]
        : [];
    var p = s.players[s.actor];
    if (p.id !== id) return [];
    var call = Math.min(s.target - p.bet, p.stack);
    var list = call
      ? [
          { decision: { type: "fold" }, label: "Fold" },
          {
            decision: { type: "call" },
            label: "Call " + call + (call === p.stack ? " all-in" : ""),
          },
        ]
      : [{ decision: { type: "check" }, label: "Check" }];
    var max = p.bet + p.stack;
    // Several short all-ins can cumulatively reopen action. Measure from
    // the bet each player last faced, not from the last aggressor.
    var open = p.actedAt === null || s.target - p.actedAt >= s.increment;
    if (open && max > s.target && s.players.filter(canBet).length > 1) {
      var min = Math.min(s.target + s.increment, max);
      var decision = { type: "raise", to: min };
      if (min === max)
        list.push({ decision: decision, label: "All-in to " + max });
      else
        list.push({
          decision: decision,
          label: (s.target ? "Raise to " : "Bet ") + min + "–" + max,
          required: true,
          schema: {
            fields: {
              to: { kind: "number", integer: true, min: min, max: max },
            },
          },
        });
    }
    return list;
  }

  function accepts(s, id, d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return false;
    return options(s, id).some(function (o) {
      if (Object.keys(d).length !== Object.keys(o.decision).length)
        return false;
      return Object.keys(o.decision).every(function (key) {
        if (key === "to" && o.schema) {
          var range = o.schema.fields.to;
          return (
            Number.isInteger(d.to) && d.to >= range.min && d.to <= range.max
          );
        }
        return d[key] === o.decision[key];
      });
    });
  }

  function apply(state, id, d) {
    if (!accepts(state, id, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    s.serial++;
    if (d.type === "continue") {
      if (s.hand >= limit || s.players.filter(funded).length === 1)
        s.phase = "over";
      else {
        s.recap = {
          hand: s.hand,
          board: s.board,
          wins: s.result.wins,
          total: s.result.total,
          shown: s.players
            .filter(function (p) {
              return s.result.show && live(p);
            })
            .map(function (p) {
              return { seat: p.seat, cards: p.hole };
            }),
        };
        deal(s);
      }
      return s;
    }
    var p = s.players[s.actor],
      verb = d.type,
      amount = 0;
    if (d.type === "fold") p.folded = true;
    else if (d.type === "call") amount = put(p, s.target - p.bet);
    else if (d.type === "raise") {
      if (!s.target) verb = "bet";
      put(p, d.to - p.bet);
      amount = d.to;
      s.increment = Math.max(s.increment, d.to - s.target);
      s.target = d.to;
    }
    p.actedAt = p.bet;
    s.last = {
      seat: p.seat,
      street: s.phase,
      verb: verb,
      amount: amount,
      allIn: p.stack === 0,
    };
    s.history.push(s.last);
    s.history = s.history.slice(-16);
    advance(s, p.seat);
    return s;
  }

  function project(s, id) {
    var me = seatOf(s, id);
    var players = s.players.map(function (p) {
      var visible =
        id === null || p.seat === me || (s.result && s.result.show && live(p));
      var cards = visible ? p.hole : [];
      var hand =
        cards.length && s.board.length >= 3
          ? best(s.board.concat(cards))
          : null;
      return {
        seat: p.seat,
        id: p.id,
        name: p.name,
        stack: p.stack,
        bet: p.bet,
        paid: p.paid,
        status: p.out
          ? "out"
          : p.folded
            ? "folded"
            : s.result
              ? "settled"
              : p.stack
                ? "in"
                : "all-in",
        cards: cards,
        rank: hand && hand.name,
        best: hand && hand.cards,
      };
    });
    var common = {
      hand: s.hand,
      limit: limit,
      phase: s.phase,
      me: me,
      button: s.button,
      sb: s.sb,
      bb: s.bb,
      blinds: [s.blind / 2, s.blind],
      board: s.board,
      pot: s.result ? s.result.total : pot(s),
      target: s.result ? 0 : s.target,
      history: s.history,
      payout: s.result,
      previous: s.recap,
    };
    var agent = Object.assign({}, common, {
      seats: players.map(function (p) {
        var row = {
          seat: p.seat,
          name: p.name,
          stack: p.stack,
          bet: p.bet,
          paid: p.paid,
          status: p.status,
        };
        if (p.cards.length)
          Object.assign(row, { cards: p.cards, rank: p.rank, best: p.best });
        return row;
      }),
    });
    return {
      view: Object.assign({}, common, {
        serial: s.serial,
        players: players,
        last: s.last,
      }),
      agentView: agent,
    };
  }

  function opportunities(s, id) {
    if (s.phase === "over") return [];
    var list = options(s, id);
    var key = "holdem-" + s.hand + "-" + s.serial;
    if (id === "__system__")
      return list.length
        ? [
            {
              id: key,
              kind: "phase",
              prompt: "Finish the hand.",
              decision: { type: "choose", options: list },
              deadline: {
                id: key,
                timeoutMs: 5000,
                onExpire: list[0].decision,
              },
            },
          ]
        : [];
    var seat = seatOf(s, id);
    if (seat < 0) return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (!list.length)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          chat: chat,
          prompt:
            s.phase === "recap"
              ? "Payouts complete. The table advances automatically."
              : (s.players[seat].out ? "Eliminated. " : "") +
                "Waiting for seat " +
                s.actor +
                ".",
        },
      ];
    return [
      {
        id: key,
        kind: "turn",
        chat: chat,
        prompt:
          "Pot " +
          pot(s) +
          ". " +
          (s.target > s.players[seat].bet
            ? "Facing " + s.target + "."
            : "Free to check.") +
          (list.some(function (o) {
            return o.schema;
          })
            ? " Raise to the new street total. Max is all-in."
            : ""),
        decision: { type: "choose", options: list },
        deadline: { id: key, timeoutMs: 60000, onExpire: list[0].decision },
      },
    ];
  }

  function outcome(s) {
    if (s.phase !== "over") return null;
    var high = Math.max.apply(
      null,
      s.players.map(function (p) {
        return p.stack;
      }),
    );
    var leaders = s.players.filter(function (p) {
      return p.stack === high;
    });
    var summary = "Top stack · " + high + " chips";
    return leaders.length === s.players.length
      ? { type: "draw", summary: summary }
      : {
          type: "winners",
          playerIds: leaders.map(function (p) {
            return p.id;
          }),
          summary: summary,
        };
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
            code: "invalid_choice",
            error: "Use a current action and a legal whole-chip total.",
          };
    },
  };
})();
export default GameLogic;
