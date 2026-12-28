var GameLogic = (function () {
  // The project's original Rentopoly BOARD (games@df4143a), with harbor names and art.
  var districts = [
    "Driftwood",
    "Lagoon",
    "Rose Beach",
    "Sunset",
    "Coral Cove",
    "Sunrise Bay",
    "Palm Coast",
    "Royal Cape",
  ];
  function stop(name, kind, icon, cost, amount) {
    return {
      name: name,
      kind: kind,
      icon: icon,
      cost: cost,
      amount: amount,
      district: -1,
      buildCost: 0,
      rents: [],
      redeemCost: cost / 2 + Math.ceil(cost / 20),
      owner: -1,
      level: 0,
      mortgaged: false,
    };
  }
  function shop(name, icon, district, cost, buildCost, rents) {
    return Object.assign(stop(name, "shop", icon, cost, 0), {
      district: district,
      buildCost: buildCost,
      rents: rents,
    });
  }
  function route() {
    return [
      stop("Marina", "port", "port", 0, 0),
      shop("Ice Pop", "ice", 0, 60, 50, [2, 10, 30, 90, 160, 250]),
      stop("Mail", "mail", "mail", 0, 0),
      shop("Palm Cafe", "cafe", 0, 60, 50, [4, 20, 60, 180, 320, 450]),
      stop("Port Duty", "tax", "duty", 0, 200),
      stop("Bay Ferry", "ferry", "ferry", 200, 0),
      shop("Surf Shack", "surf", 1, 100, 50, [6, 30, 90, 270, 400, 550]),
      stop("Tide", "tide", "tide", 0, 0),
      shop("Kite Park", "surf", 1, 100, 50, [6, 30, 90, 270, 400, 550]),
      shop("Reef Shop", "club", 1, 120, 50, [8, 40, 100, 300, 450, 600]),
      stop("Dry Dock", "dock", "dock", 0, 0),
      shop("Pearl Spa", "hotel", 2, 140, 100, [10, 50, 150, 450, 625, 750]),
      stop("Wind Farm", "utility", "wind", 150, 0),
      shop("Rose Cafe", "cafe", 2, 140, 100, [10, 50, 150, 450, 625, 750]),
      shop("Pink Pier", "pizza", 2, 160, 100, [12, 60, 180, 500, 700, 900]),
      stop("Jet Ferry", "ferry", "ferry", 200, 0),
      shop("Sun Motel", "hotel", 3, 180, 100, [14, 70, 200, 550, 750, 950]),
      stop("Mail", "mail", "mail", 0, 0),
      shop("Lemonade", "ice", 3, 180, 100, [14, 70, 200, 550, 750, 950]),
      shop("Pizza Pier", "pizza", 3, 200, 100, [16, 80, 220, 600, 800, 1000]),
      stop("Festival", "festival", "wheel", 0, 0),
      shop("Star Club", "club", 4, 220, 150, [18, 90, 250, 700, 875, 1050]),
      stop("Tide", "tide", "tide", 0, 0),
      shop("Joy Arcade", "arcade", 4, 220, 150, [18, 90, 250, 700, 875, 1050]),
      shop("Moon Bar", "cafe", 4, 240, 150, [20, 100, 300, 750, 925, 1100]),
      stop("Cay Ferry", "ferry", "ferry", 200, 0),
      shop("Sun Deck", "surf", 5, 260, 150, [22, 110, 330, 800, 975, 1150]),
      shop("Gold Pier", "pizza", 5, 260, 150, [22, 110, 330, 800, 975, 1150]),
      stop("Solar Bay", "utility", "sun", 150, 0),
      shop("Ray Beach", "ice", 5, 280, 150, [24, 120, 360, 850, 1025, 1200]),
      stop("Squall", "storm", "storm", 0, 0),
      shop("Coral Inn", "hotel", 6, 300, 200, [26, 130, 390, 900, 1100, 1275]),
      shop("Wave Club", "club", 6, 300, 200, [26, 130, 390, 900, 1100, 1275]),
      stop("Mail", "mail", "mail", 0, 0),
      shop("Turtle Bay", "surf", 6, 320, 200, [28, 150, 450, 1000, 1200, 1400]),
      stop("Reef Ferry", "ferry", "ferry", 200, 0),
      stop("Tide", "tide", "tide", 0, 0),
      shop("Sky Club", "club", 7, 350, 200, [35, 175, 500, 1100, 1300, 1500]),
      stop("Yacht Tax", "tax", "duty", 0, 100),
      shop("Crown Inn", "hotel", 7, 400, 200, [50, 200, 600, 1400, 1700, 2000]),
    ];
  }
  var decks = {
    tide: [
      { name: "Perfect surf", cash: 85 },
      { name: "Torn sails", cash: -70 },
      { name: "Regatta prize", cash: 140 },
      { name: "Salt damage", repair: 25 },
      { name: "Coast guard escort", dock: true },
      { name: "Tailwind to the marina", port: true },
      { name: "Whale watching", cash: 100 },
      { name: "Rescue tow", cash: -110 },
    ],
    mail: [
      { name: "Postcard royalties", cash: 65 },
      { name: "Harbor permit", cash: -100 },
      { name: "Local grant", cash: 120 },
      { name: "Deck repairs", repair: 35 },
      { name: "Visitor rebate", cash: 90 },
      { name: "Late invoice", cash: -80 },
      { name: "Prize cruise to the marina", port: true },
      { name: "Tourism award", cash: 150 },
    ],
  };
  var salary = 200,
    dockFee = 50,
    maxChanges = 3;
  function setup(ctx) {
    var n = ctx.players.length;
    return {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Player" };
      }),
      spaces: route(),
      cash: Array(n).fill(1500),
      pos: Array(n).fill(0),
      out: Array(n).fill(false),
      dock: Array(n).fill(-1),
      seat: 0,
      phase: "roll",
      serial: 0,
      round: 1,
      streak: 0,
      changes: 0,
      traded: false,
      maxRound: 50,
      nextRoll: 0,
      dice: [],
      move: null,
      double: false,
      offer: null,
      auction: null,
      debt: null,
      event: "start",
      log: [],
      rolls: Array.from({ length: 512 }, function () {
        return [ctx.random.integer(1, 6), ctx.random.integer(1, 6)];
      }),
      cards: {
        tide: ctx.random.shuffle(decks.tide.slice()),
        mail: ctx.random.shuffle(decks.mail.slice()),
      },
    };
  }
  function note(s, text) {
    s.log.unshift(text);
    s.log.length = Math.min(12, s.log.length);
  }
  function playerName(s, i) {
    return s.players[i].name;
  }
  function actor(s) {
    if (s.phase === "trade") return s.offer.seller;
    if (s.phase === "auction") return s.auction.turn;
    return s.seat;
  }
  function group(s, t) {
    return t.kind === "shop"
      ? s.spaces.filter(function (x) {
          return x.district === t.district;
        })
      : [t];
  }
  function complete(s, t) {
    return (
      t.kind === "shop" &&
      t.owner >= 0 &&
      group(s, t).every(function (x) {
        return x.owner === t.owner;
      })
    );
  }
  function payment(s, t) {
    if (t.mortgaged || !t.cost) return 0;
    if (t.kind === "shop") {
      if (t.level > 0) return t.rents[t.level];
      return t.rents[0] * (complete(s, t) ? 2 : 1);
    }
    var count =
      t.owner < 0
        ? 1
        : s.spaces.filter(function (x) {
            return x.kind === t.kind && x.owner === t.owner;
          }).length;
    if (t.kind === "ferry") return [0, 25, 50, 100, 200][count];
    return (s.dice.length ? s.dice[0] + s.dice[1] : 7) * (count === 2 ? 10 : 4);
  }
  function worth(s, i) {
    return (
      s.cash[i] +
      s.spaces.reduce(function (sum, t) {
        return (
          sum +
          (t.owner === i
            ? t.cost * (t.mortgaged ? 0.5 : 1) + t.level * t.buildCost
            : 0)
        );
      }, 0)
    );
  }
  function stock(s) {
    var supply = { cottages: 32, hotels: 12 };
    s.spaces.forEach(function (t) {
      if (t.level === 5) supply.hotels--;
      else supply.cottages -= t.level;
    });
    return supply;
  }
  // Downgrading a hotel requires four bank cottages. If they are unavailable,
  // liquidate the district's improvements together to keep development even.
  function districtSale(t, bank) {
    return t.level === 5 && bank.cottages < 4;
  }
  function saleValue(s, t, all) {
    if (!all) return t.buildCost / 2;
    return group(s, t).reduce(function (total, lot) {
      return total + (lot.level * lot.buildCost) / 2;
    }, 0);
  }
  function clearLand(s, t) {
    return group(s, t).every(function (x) {
      return x.level === 0;
    });
  }
  function selectable(s, i, type) {
    var list = [];
    var bank = type === "build" ? stock(s) : null;
    s.spaces.forEach(function (t, k) {
      if (!t.cost) return;
      if (type === "take" || type === "give") {
        if (
          t.owner >= 0 &&
          !t.mortgaged &&
          clearLand(s, t) &&
          (type === "take" ? t.owner !== i : t.owner === i)
        )
          list.push(k);
        return;
      }
      if (t.owner !== i) return;
      if (type === "redeem" && t.mortgaged && s.cash[i] >= t.redeemCost)
        list.push(k);
      if (t.mortgaged) return;
      if (type === "mortgage" && clearLand(s, t)) list.push(k);
      if (
        type === "build" &&
        t.level < 5 &&
        (t.level === 4 ? bank.hotels : bank.cottages) > 0 &&
        t.buildCost <= s.cash[i] &&
        complete(s, t) &&
        group(s, t).every(function (x) {
          return !x.mortgaged && x.level >= t.level;
        })
      )
        list.push(k);
      if (
        type === "sell" &&
        t.level > 0 &&
        group(s, t).every(function (x) {
          return x.level <= t.level;
        })
      )
        list.push(k);
    });
    return list;
  }
  function choice(type, label) {
    return { decision: { type: type }, label: label };
  }
  function input(decision, label, fields) {
    return {
      decision: decision,
      label: label,
      required: true,
      schema: { fields: fields },
    };
  }
  function amountField(min, max) {
    return { kind: "number", integer: true, min: min, max: max };
  }
  function allowed(values) {
    return { kind: "enum", values: values };
  }
  function minBid(s) {
    return s.auction.high + 1;
  }
  function options(s, id) {
    var i = actor(s);
    if (s.phase === "over" || s.players[i].id !== id) return [];
    if (s.phase === "shop") {
      var lot = s.spaces[s.pos[i]];
      return [
        choice("buy", "Buy " + lot.name + " $" + lot.cost),
        choice("pass", "Send to auction"),
      ];
    }
    if (s.phase === "auction") {
      var min = minBid(s);
      return [
        choice("withdraw", "Drop out"),
        input({ type: "bid", price: min }, "Bid $" + min + " or more", {
          price: amountField(min, s.cash[i]),
        }),
      ];
    }
    if (s.phase === "trade")
      return [
        choice("decline", "Decline offer"),
        choice("accept", "Accept offer"),
      ];
    var list = [];
    if (s.phase === "roll") {
      list.push(choice("roll", s.dock[i] === -1 ? "Roll dice" : "Try doubles"));
      if (s.dock[i] !== -1 && s.cash[i] >= dockFee)
        list.push(choice("pay_fee", "Pay $50 and roll"));
      if (s.changes >= maxChanges) return list;
    }
    var labels = {
      sell:
        stock(s).cottages < 4
          ? "Sell level (hotels sell whole district's buildings)"
          : "Sell building",
      mortgage: "Mortgage",
      build: "Build",
      redeem: "Clear loan",
    };
    var types =
      s.phase === "debt"
        ? ["sell", "mortgage"]
        : ["build", "redeem", "mortgage", "sell"];
    types.forEach(function (type) {
      var tiles = selectable(s, i, type);
      if (tiles.length)
        list.push(
          input({ type: type, tile: tiles[0] }, labels[type], {
            tile: allowed(tiles),
          }),
        );
    });
    if (s.phase === "debt")
      return list.length ? list : [choice("bankrupt", "Declare bankruptcy")];
    if (!s.traded) {
      var take = selectable(s, i, "take"),
        give = selectable(s, i, "give");
      if (take.length && (s.cash[i] > 0 || give.length)) {
        var target = take[0];
        list.push(
          input(
            {
              type: "propose_trade",
              take: target,
              give: s.cash[i] > 0 ? -1 : give[0],
              price: Math.min(s.cash[i], s.spaces[target].cost + 20),
            },
            "Trade deeds",
            {
              take: allowed(take),
              give: allowed([-1].concat(give)),
              price: amountField(
                give.length ? -Math.max.apply(null, s.cash) : 1,
                s.cash[i],
              ),
            },
          ),
        );
      }
    }
    return list;
  }
  function accepts(s, id, d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return false;
    var o = options(s, id).find(function (x) {
      return x.decision.type === d.type;
    });
    if (!o || Object.keys(d).length !== Object.keys(o.decision).length)
      return false;
    if (!o.schema) return true;
    if (
      !Object.keys(o.schema.fields).every(function (key) {
        var field = o.schema.fields[key],
          value = d[key];
        return (
          Number.isInteger(value) &&
          (field.kind === "enum"
            ? field.values.includes(value)
            : value >= field.min && value <= field.max)
        );
      })
    )
      return false;
    if (d.type !== "propose_trade") return true;
    return (
      (d.give !== -1 || d.price > 0) &&
      d.price >= -s.cash[s.spaces[d.take].owner]
    );
  }

  // A payment is settled in full after liquidation, or the estate goes to the creditor.
  function advance(s) {
    s.phase = "roll";
    s.double = false;
    s.streak = 0;
    s.changes = 0;
    s.traded = false;
    do {
      s.seat = (s.seat + 1) % s.players.length;
      if (s.seat === 0) {
        if (s.round === s.maxRound) {
          s.phase = "over";
          note(s, "Final round · highest net worth wins");
          return;
        }
        s.round++;
      }
    } while (s.out[s.seat]);
  }
  function finish(s) {
    if (s.double) {
      s.phase = "roll";
      s.double = false;
      return;
    }
    advance(s);
  }
  function charge(s, total, creditor, reason, sail) {
    var i = s.seat;
    if (total > s.cash[i]) {
      s.debt = {
        amount: total,
        creditor: creditor,
        reason: reason,
        sail: sail,
      };
      s.phase = "debt";
      note(s, playerName(s, i) + " owes $" + total + " · " + reason);
      return;
    }
    s.cash[i] -= total;
    if (creditor >= 0) s.cash[creditor] += total;
    note(s, playerName(s, i) + " paid $" + total + " · " + reason);
    s.event = creditor >= 0 ? "rent" : "loss";
    if (sail) travel(s);
    else finish(s);
  }
  function bankrupt(s) {
    var i = s.seat,
      creditor = s.debt.creditor;
    if (creditor >= 0) s.cash[creditor] += s.cash[i];
    s.cash[i] = 0;
    s.spaces.forEach(function (t) {
      if (t.owner !== i) return;
      t.owner = creditor;
      t.level = 0;
      if (creditor < 0) t.mortgaged = false;
    });
    s.out[i] = true;
    s.dock[i] = -1;
    s.debt = null;
    s.double = false;
    note(s, playerName(s, i) + " went bankrupt");
    if (
      s.out.filter(function (x) {
        return !x;
      }).length === 1
    )
      s.phase = "over";
    else advance(s);
  }
  function raise(s, type, k) {
    var t = s.spaces[k],
      i = s.seat;
    var all = type === "sell" && districtSale(t, stock(s));
    if (type === "sell") {
      s.cash[i] += saleValue(s, t, all);
      if (all)
        group(s, t).forEach(function (x) {
          x.level = 0;
        });
      else t.level--;
    }
    if (type === "build") {
      s.cash[i] -= t.buildCost;
      t.level++;
    }
    if (type === "mortgage") {
      s.cash[i] += t.cost / 2;
      t.mortgaged = true;
    }
    if (type === "redeem") {
      s.cash[i] -= t.redeemCost;
      t.mortgaged = false;
    }
    var labels = {
      sell: all ? "sold district buildings at" : "sold a building at",
      build: "built at",
      mortgage: "mortgaged",
      redeem: "redeemed",
    };
    note(s, playerName(s, i) + " " + labels[type] + " " + t.name);
    if (s.debt) {
      if (s.cash[i] >= s.debt.amount) {
        var bill = s.debt;
        s.debt = null;
        charge(s, bill.amount, bill.creditor, bill.reason, bill.sail);
      }
    } else s.changes++;
  }
  function deed(s, t, buyer, price) {
    t.owner = buyer;
    s.cash[buyer] -= price;
    note(s, playerName(s, buyer) + " bought " + t.name + " for $" + price);
    s.event = "buy";
  }
  function nextBid(s) {
    var a = s.auction;
    for (var k = 1; k <= s.players.length; k++) {
      var i = (a.turn + k) % s.players.length;
      if (!s.out[i] && a.bidder !== i && !a.left[i] && s.cash[i] >= minBid(s)) {
        a.turn = i;
        return;
      }
    }
    var t = s.spaces[a.tile];
    if (a.bidder >= 0) deed(s, t, a.bidder, a.high);
    else note(s, t.name + " went unsold");
    s.auction = null;
    finish(s);
  }
  function auction(s) {
    s.phase = "auction";
    s.auction = {
      tile: s.pos[s.seat],
      turn: s.seat,
      high: 0,
      bidder: -1,
      left: s.out.slice(),
    };
    note(s, "Auction · " + s.spaces[s.auction.tile].name);
    nextBid(s);
  }

  function sendToDock(s) {
    s.pos[s.seat] = 10;
    s.dock[s.seat] = 0;
    s.double = false;
    s.event = "dock";
    note(s, playerName(s, s.seat) + " to Dry Dock · roll doubles or pay $50");
    finish(s);
  }
  function bonus(s, amount, label) {
    s.cash[s.seat] += amount;
    s.event = "bonus";
    note(s, playerName(s, s.seat) + " +$" + amount + " · " + label);
    finish(s);
  }
  function draw(s, kind) {
    var deck = s.cards[kind];
    var card = deck.shift();
    deck.push(card);
    if (card.dock) {
      sendToDock(s);
      return;
    }
    if (card.port) {
      s.pos[s.seat] = 0;
      bonus(s, salary, card.name);
      return;
    }
    var amount = card.repair
      ? -card.repair *
        s.spaces.reduce(function (n, x) {
          return n + (x.owner === s.seat ? x.level : 0);
        }, 0)
      : card.cash;
    if (amount < 0) charge(s, -amount, -1, card.name, false);
    else bonus(s, amount, card.name);
  }
  function land(s) {
    var i = s.seat,
      t = s.spaces[s.pos[i]];
    if (t.kind === "tide" || t.kind === "mail") {
      draw(s, t.kind);
      return;
    }
    if (t.kind === "storm") {
      sendToDock(s);
      return;
    }
    if (t.kind === "tax") {
      charge(s, t.amount, -1, t.name, false);
      return;
    }
    if (t.cost && t.owner === -1) {
      if (s.cash[i] < t.cost) auction(s);
      else {
        s.phase = "shop";
        note(s, playerName(s, i) + " landed on " + t.name);
      }
      return;
    }
    if (t.owner !== -1 && t.owner !== i && !t.mortgaged) {
      charge(
        s,
        payment(s, t),
        t.owner,
        t.name + " → " + playerName(s, t.owner),
        false,
      );
      return;
    }
    note(
      s,
      playerName(s, i) + " · " + t.name + (t.mortgaged ? " on loan" : ""),
    );
    finish(s);
  }
  function roll(s, paid) {
    var i = s.seat;
    var dice = s.rolls[s.nextRoll++ % s.rolls.length].slice();
    s.dice = dice;
    var pair = dice[0] === dice[1];
    var trapped = s.dock[i] !== -1;
    s.move = null;
    if (trapped) {
      if (paid) {
        s.cash[i] -= dockFee;
        note(s, playerName(s, i) + " paid $50 to sail");
      } else if (!pair) {
        s.dock[i]++;
        if (s.dock[i] === 3) {
          s.dock[i] = -1;
          charge(s, dockFee, -1, "Dry Dock release", true);
        } else {
          note(s, playerName(s, i) + " missed doubles in Dry Dock");
          finish(s);
        }
        return;
      }
      s.dock[i] = -1;
    }
    s.double = pair && (!trapped || paid);
    if (s.double && ++s.streak === 3) {
      sendToDock(s);
      return;
    }
    travel(s);
  }
  function travel(s) {
    var i = s.seat,
      dice = s.dice;
    var steps = dice[0] + dice[1],
      start = s.pos[i];
    s.move = { seat: i, start: start, steps: steps, serial: s.serial };
    s.pos[i] = (start + steps) % s.spaces.length;
    if (start + steps >= s.spaces.length) {
      s.cash[i] += salary;
      note(s, playerName(s, i) + " +$200 · crossed Marina");
    }
    land(s);
  }
  function trade(s, d) {
    var i = s.seat;
    if (d.type === "propose_trade") {
      var seller = s.spaces[d.take].owner;
      s.offer = {
        buyer: i,
        seller: seller,
        take: d.take,
        give: d.give,
        price: d.price,
      };
      s.traded = true;
      s.phase = "trade";
      note(s, playerName(s, i) + " wants " + s.spaces[d.take].name);
      return;
    }
    var o = s.offer;
    if (d.type === "accept") {
      s.cash[i] -= o.price;
      s.cash[o.seller] += o.price;
      s.spaces[o.take].owner = i;
      if (o.give !== -1) s.spaces[o.give].owner = o.seller;
    }
    note(
      s,
      playerName(s, o.seller) +
        (d.type === "accept" ? " traded " : " kept ") +
        s.spaces[o.take].name,
    );
    s.offer = null;
    s.phase = "roll";
  }
  function apply(state, id, d) {
    if (!accepts(state, id, d)) return state;
    // Roll pairs never mutate. Share the precomputed tape between successive states.
    var s = JSON.parse(
      JSON.stringify(Object.assign({}, state, { rolls: undefined })),
    );
    s.rolls = state.rolls;
    s.serial++;
    s.event = d.type;
    if (d.type === "roll" || d.type === "pay_fee")
      roll(s, d.type === "pay_fee");
    else if (d.type === "pass") auction(s);
    else if (d.type === "buy") {
      var t = s.spaces[s.pos[s.seat]];
      deed(s, t, s.seat, t.cost);
      finish(s);
    } else if (d.type === "bid" || d.type === "withdraw") {
      var a = s.auction;
      if (d.type === "bid") {
        a.high = d.price;
        a.bidder = a.turn;
        note(s, playerName(s, a.turn) + " bid $" + d.price);
      } else a.left[a.turn] = true;
      nextBid(s);
    } else if (d.type === "propose_trade" || s.phase === "trade") trade(s, d);
    else if (d.type === "bankrupt") bankrupt(s);
    else raise(s, d.type, d.tile);
    return s;
  }
  function project(s, id) {
    var bank = stock(s);
    var spaces = s.spaces.map(function (t) {
      return Object.assign({}, t, {
        rent: payment(s, t),
        sellDistrict: districtSale(t, bank),
        salePrice: t.level ? saleValue(s, t, districtSale(t, bank)) : 0,
        complete: complete(s, t),
        districtName: districts[t.district] || null,
      });
    });
    var focus =
      s.phase === "auction"
        ? s.auction.tile
        : s.phase === "shop"
          ? s.pos[s.seat]
          : s.phase === "trade"
            ? s.offer.take
            : null;
    var view = {
      players: s.players,
      spaces: spaces,
      cash: s.cash,
      pos: s.pos,
      out: s.out,
      dock: s.dock,
      round: s.round,
      net: s.players.map(function (_, i) {
        return worth(s, i);
      }),
      streak: s.streak,
      changesLeft: maxChanges - s.changes,
      tradeUsed: s.traded,
      maxRound: s.maxRound,
      stock: bank,
      phase: s.phase,
      serial: s.serial,
      dice: s.dice,
      move: s.move,
      log: s.log,
      event: s.event,
      offer: s.offer,
      auction: s.auction
        ? {
            tile: s.auction.tile,
            high: s.auction.high,
            bidder: s.auction.bidder,
            left: s.auction.left,
          }
        : null,
      debt: s.debt
        ? {
            amount: s.debt.amount,
            shortfall: s.debt.amount - s.cash[s.seat],
            reason: s.debt.reason,
            creditor: s.debt.creditor,
          }
        : null,
      focus: focus,
    };
    return {
      view: view,
      agentView: {
        me: s.players.findIndex(function (p) {
          return p.id === id;
        }),
        phase: s.phase,
        round: s.round,
        maxRound: s.maxRound,
        dice: view.dice,
        streak: view.streak,
        changesLeft: view.changesLeft,
        tradeUsed: view.tradeUsed,
        stock: view.stock,
        players: s.players.map(function (p, i) {
          return {
            name: p.name,
            cash: s.cash[i],
            net: view.net[i],
            position: s.pos[i],
            out: s.out[i],
            dock: s.dock[i] >= 0,
            dockMisses: Math.max(0, s.dock[i]),
          };
        }),
        columns:
          "tile,name,district or kind,price or tax,owner (-1 bank),level,loan,rent,build cost,shop rents by level 0–5,redeem cost,sale proceeds",
        spaces: spaces.map(function (t, k) {
          return [
            k,
            t.name,
            t.districtName || t.kind,
            t.cost || t.amount,
            t.owner,
            t.level,
            t.mortgaged,
            t.rent,
            t.buildCost,
            t.rents,
            t.redeemCost,
            t.salePrice,
          ];
        }),
        offer: view.offer,
        auction: view.auction,
        debt: view.debt,
        focus: focus,
        last: s.log[0] || "",
      },
    };
  }
  function opportunities(s, id) {
    if (
      s.phase === "over" ||
      !s.players.some(function (p) {
        return p.id === id;
      })
    )
      return [];
    var list = options(s, id),
      chat = { channels: ["room"], defaultChannel: "room", memberships: [] };
    if (!list.length)
      return [
        {
          id: "wait",
          kind: "wait",
          prompt: "Waiting for " + playerName(s, actor(s)),
          decision: { type: "none" },
          chat: chat,
        },
      ];
    var prompts = {
      roll: "Manage deeds or roll the dice.",
      shop: "Buy or send to auction?",
      auction: "Raise the bid or withdraw.",
      trade: "Accept the offered exchange?",
      debt: "Raise cash to settle the bill.",
    };
    var key = "move-" + s.serial;
    return [
      {
        kind: "turn",
        id: key,
        prompt: prompts[s.phase],
        decision: { type: "choose", options: list },
        deadline: {
          id: key,
          timeoutMs: s.phase === "auction" ? 20000 : 60000,
          onExpire: list[0].decision,
        },
        chat: chat,
      },
    ];
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var best = s.out.indexOf(false),
      live = 0;
    for (var i = 0; i < s.players.length; i++) {
      if (s.out[i]) continue;
      live++;
      if (worth(s, i) > worth(s, best)) best = i;
    }
    return {
      type: "winners",
      playerIds: [s.players[best].id],
      summary:
        playerName(s, best) +
        (live === 1
          ? " is the last owner standing"
          : " wins with $" + worth(s, best) + " net worth"),
    };
  }
  return {
    rules: { visibility: "public" },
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
            error: "Check the deed, available cash and terms of this move.",
            code: "invalid_move",
          };
    },
  };
})();
export default GameLogic;
