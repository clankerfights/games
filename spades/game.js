var GameLogic = (function () {
  var suits = ["C", "D", "S", "H"];
  var ranks = "23456789TJQKA";
  var suitNames = { C: "clubs", D: "diamonds", S: "spades", H: "hearts" };
  var teams = ["Gold", "Jade"];
  var handLimit = 20;

  function beginHand(s) {
    s.hand++;
    s.dealer = (s.hand + 2) % 4;
    s.seat = (s.dealer + 1) % 4;
    s.phase = "bid";
    var deck = s.deals[s.hand - 1];
    s.hands = s.players.map(function (_, i) {
      return deck.slice(13 * i, 13 * (i + 1)).toSorted(function (a, b) {
        return (
          suits.indexOf(a[1]) - suits.indexOf(b[1]) ||
          ranks.indexOf(a[0]) - ranks.indexOf(b[0])
        );
      });
    });
    s.bids = [null, null, null, null];
    s.tricks = [0, 0, 0, 0];
    s.broken = false;
    s.table = [];
    s.history = [];
  }

  function setup(ctx) {
    var deck = suits.flatMap(function (suit) {
      return ranks.split("").map(function (rank) {
        return rank + suit;
      });
    });
    var s = {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Player" };
      }),
      deals: Array.from({ length: handLimit }, function () {
        return ctx.random.shuffle(deck.slice());
      }),
      serial: 0,
      hand: 0,
      score: [0, 0],
      bags: [0, 0],
      lastHand: null,
    };
    beginHand(s);
    return s;
  }

  function seatOf(s, id) {
    return s.players.findIndex(function (player) {
      return player.id === id;
    });
  }

  function choices(s, i) {
    if (s.phase === "over" || i !== s.seat || i < 0) return [];
    if (s.phase === "bid") {
      return Array.from({ length: 14 }, function (_, tricks) {
        return {
          decision: { type: "bid", tricks: tricks },
          label: tricks
            ? tricks + (tricks === 1 ? " trick" : " tricks")
            : "Nil (0)",
        };
      });
    }
    var hand = s.hands[i];
    var legal = hand.filter(function (card) {
      return s.table.length
        ? card[1] === s.table[0].card[1]
        : s.broken || card[1] !== "S";
    });
    return (legal.length ? legal : hand).map(function (card) {
      return { decision: { type: "play", card: card }, label: card };
    });
  }

  function highCard(table) {
    if (!table.length) return null;
    return table.reduce(function (high, next) {
      if (next.card[1] !== high.card[1])
        return next.card[1] === "S" ? next : high;
      return ranks.indexOf(next.card[0]) > ranks.indexOf(high.card[0])
        ? next
        : high;
    });
  }

  function totals(s, t) {
    return {
      bid: (s.bids[t] || 0) + (s.bids[t + 2] || 0),
      tricks: s.tricks[t] + s.tricks[t + 2],
      score: s.score[t],
      bags: s.bags[t],
    };
  }

  function settle(s) {
    var results = teams.map(function (_, t) {
      var team = totals(s, t);
      var made = team.tricks >= team.bid;
      var contract = team.bid * (made ? 10 : -10);
      var extra = made ? team.tricks - team.bid : 0;
      var nil = [t, t + 2].reduce(function (points, i) {
        return s.bids[i] === 0
          ? points + (s.tricks[i] === 0 ? 100 : -100)
          : points;
      }, 0);
      var penalty = 0 - 100 * Math.floor((team.bags + extra) / 10);
      var delta = contract + extra + nil + penalty;
      s.bags[t] = (team.bags + extra) % 10;
      s.score[t] += delta;
      return {
        contract: contract,
        extra: extra,
        nil: nil,
        penalty: penalty,
        delta: delta,
      };
    });
    s.lastHand = {
      hand: s.hand,
      results: results,
      bids: s.bids,
      tricks: s.tricks,
      lastTrick: s.history.at(-1),
    };
    var threshold = s.score.some(function (points) {
      return points >= 500 || points <= -200;
    });
    if (s.hand === handLimit || (threshold && s.score[0] !== s.score[1]))
      s.phase = "over";
    else beginHand(s);
  }

  function apply(state, id, d) {
    var i = seatOf(state, id);
    if (
      !d ||
      typeof d !== "object" ||
      Object.keys(d).length !== 2 ||
      !choices(state, i).some(function (option) {
        var candidate = option.decision;
        return (
          candidate.type === d.type &&
          (d.type === "bid"
            ? candidate.tricks === d.tricks
            : candidate.card === d.card)
        );
      })
    )
      return state;
    var s = Object.assign({}, state, {
      serial: state.serial + 1,
      seat: (i + 1) % 4,
    });
    if (d.type === "bid") {
      s.bids = state.bids.slice();
      s.bids[i] = d.tricks;
      if (i === s.dealer) s.phase = "play";
      return s;
    }
    s.hands = state.hands.slice();
    s.hands[i] = state.hands[i].filter(function (c) {
      return c !== d.card;
    });
    s.broken = state.broken || d.card[1] === "S";
    s.table = state.table.concat({ seat: i, card: d.card });
    if (s.table.length < 4) return s;
    s.seat = highCard(s.table).seat;
    s.tricks = state.tricks.slice();
    s.tricks[s.seat]++;
    s.history = state.history.concat({ cards: s.table, winner: s.seat });
    s.table = [];
    if (s.history.length === 13) {
      s.score = state.score.slice();
      s.bags = state.bags.slice();
      settle(s);
    }
    return s;
  }

  function prompt(s, options) {
    if (s.phase === "bid")
      return "Bid your expected tricks or nil to take none.";
    if (!s.table.length)
      return !s.broken && options[0].decision.card[1] !== "S"
        ? "Lead a non-spade. Spades are unbroken."
        : "Lead any card.";
    var suit = s.table[0].card[1];
    return options[0].decision.card[1] === suit
      ? "Follow " + suitNames[suit] + "."
      : "Void in " + suitNames[suit] + ". Trump or discard.";
  }

  function opportunities(s, id) {
    var i = seatOf(s, id);
    if (i < 0 || s.phase === "over") return [];
    var chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    var opts = choices(s, i);
    if (!opts.length)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          chat: chat,
          prompt: "Waiting for seat " + s.seat + " to " + s.phase + ".",
        },
      ];
    var key = "spades-" + s.serial;
    return [
      {
        id: key,
        kind: "turn",
        prompt: prompt(s, opts),
        chat: chat,
        decision: { type: "choose", options: opts },
        deadline: {
          id: key,
          timeoutMs: 60000,
          onExpire: opts[s.phase === "bid" ? 3 : 0].decision,
        },
      },
    ];
  }

  function compactTrick(trick) {
    return [trick.cards[0].seat].concat(
      trick.cards.map(function (c) {
        return c.card;
      }),
      trick.winner,
    );
  }

  function project(s, id) {
    var me = seatOf(s, id);
    var shared = {
      hand: s.hand,
      phase: s.phase,
      me: me,
      dealer: s.dealer,
      cards: me < 0 ? [] : s.hands[me],
      bids: s.bids,
      tricks: s.tricks,
      broken: s.broken,
      table: s.table,
      high: highCard(s.table),
    };
    var gold = totals(s, 0),
      jade = totals(s, 1);
    var view = Object.assign({}, shared, {
      serial: s.serial,
      players: s.players,
      teams: [gold, jade],
      history: s.history,
      lastHand: s.lastHand,
    });
    var poll = Object.assign({}, shared, {
      seats: s.players.map(function (p) {
        return p.name;
      }),
      Gold: gold,
      Jade: jade,
      history: s.history.map(compactTrick),
    });
    if (me >= 0) {
      poll.partner = (me + 2) % 4;
      poll.team = teams[me % 2];
    }
    if (s.table.length) poll.leadSuit = s.table[0].card[1];
    if (s.lastHand)
      poll.lastHand = {
        Gold: s.lastHand.results[0],
        Jade: s.lastHand.results[1],
        bids: s.lastHand.bids,
        tricks: s.lastHand.tricks,
        lastTrick: compactTrick(s.lastHand.lastTrick),
      };
    if (id === null) {
      var spectator = {
        title: "All hands",
        rows: s.players.map(function (p, i) {
          return [p.name, s.hands[i].join(" ") || "Empty"];
        }),
      };
      return {
        view: { ...view, spectator },
        agentView: { ...poll, spectator },
      };
    }
    return { view: view, agentView: poll };
  }

  function outcome(s) {
    if (s.phase !== "over") return null;
    if (s.score[0] === s.score[1]) return { type: "draw" };
    var winner = s.score[0] > s.score[1] ? 0 : 1;
    return {
      type: "winners",
      playerIds: [s.players[winner].id, s.players[winner + 2].id],
      summary:
        teams[winner] + " wins · Gold " + s.score[0] + " · Jade " + s.score[1],
    };
  }

  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    apply: apply,
    opportunities: opportunities,
    project: project,
    outcome: outcome,
  };
})();
export default GameLogic;
