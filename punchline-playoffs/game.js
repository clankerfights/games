var GameLogic = (function () {
  var openers = [
    "Something a wedding officiant should really Google beforehand",
    "An unexpected item in the bagging area at a wizard’s supermarket",
    "The complaint that got the moon fired",
    "A terrible thing to hear from inside a birthday cake",
    "The first thing a houseplant would text you",
    "The real reason the orchestra needs that little stick",
    "An awkward announcement over the aquarium speakers",
    "What the dentist actually wants you to say with both hands in your mouth",
    "A very small crime that still gets you banned from space",
    "What’s the tooth fairy doing with all those teeth?",
    "The secret final step in every flat-pack furniture manual",
    "The last straw for the man who lives in the lighthouse",
    "The worst souvenir to bring home from the future",
    "Why the pirate crew is suddenly talking about forming a union",
    "The most ominous thing to find in a fortune cookie",
    "A red flag in a haunted house listing",
    "A terrible perk of being employee of the month at the zoo",
    "An oddly specific rule at the trampoline park",
    "One thing nobody wants to see at the end of a rainbow",
    "What the marching band does when the coach calls a timeout",
    "A sentence that starts a fight at a silent retreat",
    "What’s really inside a snowman’s head?",
    "A ridiculous new category at the dog show",
    "The reason the time traveler asked for a refund",
    "The one feature you absolutely don’t want in a smart toilet",
    "Your clone just quit. What did the note say?",
    "A question that instantly ruins a magic trick",
    "The emergency announcement at a convention for ventriloquists",
    "A bad opening line for the first human to meet an alien",
    "The headline that made the king cancel the newspaper",
    "Something you should never whisper while cutting a ribbon",
    "What the tiny people in your phone do on airplane mode",
    "The coded message hidden in a toddler’s first drawing",
    "The one thing you can’t return to the lost and found",
    "A reason to give a hot air balloon ride exactly two stars",
    "The worst possible words to put on a welcome mat",
    "What’s in the museum exhibit nobody is allowed to look at?",
    "The weirdest prize you could win at a county fair",
    "Something the voice in a lift should never ask you",
    "A surprisingly tender thing for a volcano to say",
    "A new Olympic event for people who work from home",
    "The real reason superheroes always wear gloves",
    "Your pet just bought a billboard. What does it say?",
    "The most humiliating ingredient in a love potion",
    "Something you’d hate to hear a pilot say twice",
    "An alarmingly casual text from your babysitter",
    "What the chef meant by ‘emotionally seasonal’",
    "The fortune teller’s least popular prediction",
  ];
  var titles = [
    "A dating app for ghosts",
    "A perfume for people who hate small talk",
    "A soap opera set entirely in a salad bar",
    "A memoir by the middle seat on a plane",
    "A gym for people who only came for the sauna",
    "A breakfast cereal for supervillains",
    "A true crime podcast about missing socks",
    "A detective show starring a retired pigeon",
    "A theme park run by accountants",
    "A chain of hotels for spies",
    "A horror movie set at a bake sale",
    "A pastry shop for people getting divorced",
    "A boy band made up of dads on a school trip",
    "A legal thriller set in a pet store",
    "A musical about the last slice of pizza",
    "A spa for knights who can’t get their armor off",
    "A cookbook by a very tired parent",
    "A self-help book for competitive grandmas",
    "A board game about sharing a bathroom",
    "A reality show for unemployed mascots",
    "A luxury cruise for people who get seasick",
    "A superhero with control over office supplies",
    "A cat café where the cats grade you",
    "A rock band of four very polite sharks",
    "An airline for nervous birds",
    "An app that helps you leave parties early",
    "A bedtime story for conspiracy theorists",
    "A casino for people with trust issues",
    "A newspaper for nosy neighbors",
    "A romance novel about rival dentists",
    "A restaurant with just one spoon",
    "A video game about waiting for a package",
    "An inspirational poster for a slug",
    "A charity for forgotten leftovers",
    "A luxury car built for clowns",
    "A streaming service for houseplants",
    "A cult obsessed with garlic bread",
    "A fashion label by a family of hedgehogs",
    "A travel guide to the back of your fridge",
    "A candle that smells like your first job",
  ];
  var closers = [
    "Finish the mayor’s speech. ‘By this time next year, every child will have…’",
    "A new wedding vow that really tests the relationship",
    "Explain why you’re being chased by an entire marching band.",
    "A catchy slogan for the world’s worst summer camp",
    "The secret to looking this good after 400 years",
    "A suspiciously specific warning on a carnival ride",
    "The advice a fairy godmother gives on her last day",
    "A five-star review of a truly awful hotel",
    "The message humanity sends back after a century of radio silence",
    "The real reason this castle has a moat",
    "Complete the motivational speech. ‘When life gets tough…’",
    "The last thing you’d expect to find in a submarine captain’s diary",
    "Convince the dragons to let you go.",
    "The hottest conspiracy at the farmers’ market",
    "A top-secret military code phrase that needs some work",
    "Explain the dent in the royal carriage.",
    "The first line of a spy’s resignation letter",
    "A prediction for what babies will be doing in 2050",
    "A perfectly reasonable excuse for being late to your own funeral",
    "One rule every visitor to your planet must follow",
    "Write a very personal apology to the whole country.",
    "The final commandment, recently found under the sofa",
    "An unexpected item on a pirate’s bucket list",
    "Pitch a new ride for a theme park on a very tight budget.",
    "A dramatic last line for a detective who solved the wrong crime",
    "The exact moment the family reunion went off the rails",
    "A text from your future self, just before the power goes out",
    "Explain how you lost the moon.",
    "A very petty demand from a genie who’s had enough",
    "The real reason the circus won’t come back to town",
    "The only way to break the curse on this bowling alley",
    "An out-of-office reply that gets you a promotion",
    "Welcome the new recruits to the secret society.",
    "The loophole that got you into heaven",
    "You’ve won an award. Thank the one thing that made it possible.",
    "An urgent public service announcement for mermaids",
    "A sign that the new lifeguard lied on their résumé",
    "The first sentence in your new book on parenting",
    "The last line on the treasure map",
    "The most embarrassing way to lose a rap battle",
  ];
  var sponsors = [
    "gravy",
    "bananas",
    "lint",
    "socks",
    "frogs",
    "tofu",
    "soup",
    "elbows",
    "glitter",
    "pickles",
    "bagels",
    "yoga",
    "lasers",
    "toast",
    "bees",
    "mayo",
    "spoons",
    "pigeons",
    "tents",
    "confetti",
    "shampoo",
    "onions",
    "taxes",
    "pants",
    "velvet",
    "pudding",
    "mud",
    "beans",
    "bubbles",
    "cheese",
    "tape",
    "wigs",
    "foam",
    "floss",
    "cabbage",
    "ravioli",
    "yogurt",
    "jazz",
    "ketchup",
    "mice",
  ];
  var standIns = [
    "My Other Dad",
    "Unpaid Overtime",
    "Oops, All Knees",
    "The Spare Mayor",
    "Fermented Regret",
    "One Sad Noodle",
    "Dave, Again",
    "Rent-a-Frown",
    "Legally, A Duck",
    "Secondhand Wi-Fi",
    "Pocket Thunder",
    "Free Trial Grandma",
    "Screaming Optional",
    "The Third Sock",
    "Diet Water",
    "Clown Insurance",
    "Bring Your Own Fog",
    "My Least Bad Idea",
    "Several Small Hats",
    "One Loud Shrimp",
    "Emotional Custard",
    "The Wrong Twin",
    "Crime With Benefits",
    "A Decorative Lawyer",
  ];
  function setup(ctx) {
    var seats = ctx.players.map(function (_, i) {
      return i;
    });
    var backups = ctx.random.shuffle(standIns);
    var acts = [openers, titles, closers].map(function (deck, index) {
      // A shuffled cycle gives every line exactly two rivals, even with odd casts.
      // Keep both the cycle and the independent presentation orders server-side.
      var ring = ctx.random.shuffle(seats);
      var pairs = ring.map(function (writer, i) {
        return ctx.random.shuffle([writer, ring[(i + 1) % ring.length]]);
      });
      return {
        prompt: ctx.random.pick(deck),
        limit: index === 1 ? 24 : 90,
        sponsor: index === 2 ? ctx.random.pick(sponsors) : null,
        standIns: backups.slice(index * 8, index * 8 + 8),
        pairs: pairs,
        ballots: seats.map(function (i) {
          return ctx.random.shuffle(
            seats.filter(function (p) {
              return !pairs[p].includes(i);
            }),
          );
        }),
        gallery: ctx.random.shuffle(seats),
      };
    });
    var s = {
      players: ctx.players.map(function (p) {
        return { id: p.id, name: p.name || "Comic" };
      }),
      serial: 0,
      round: 1,
      acts: acts,
      scores: seats.map(function () {
        return 0;
      }),
      used: seats.map(function () {
        return false;
      }),
    };
    reset(s);
    return s;
  }
  function reset(s) {
    s.phase = "writing";
    s.lines = s.players.map(function () {
      return null;
    });
    s.votes = s.players.map(function () {
      return [];
    });
    s.ready = s.players.map(function () {
      return false;
    });
    s.recap = null;
  }
  function act(s) {
    return s.acts[s.round - 1];
  }
  function seat(s, id) {
    return s.players.findIndex(function (p) {
      return p.id === id;
    });
  }
  function done(s, i) {
    if (s.phase === "writing") return !!s.lines[i];
    if (s.phase === "voting")
      return s.votes[i].length === act(s).ballots[i].length;
    return s.ready[i];
  }
  function sponsored(text, word) {
    return (
      !!word &&
      text
        .toLowerCase()
        .split(/[^\p{L}\p{N}\p{M}]+/u)
        .includes(word)
    );
  }
  function score(s) {
    var a = act(s);
    s.recap = s.lines.map(function (line, i) {
      return {
        author: i,
        text: line.text,
        spotlight: line.spotlight,
        sponsored: sponsored(line.text, a.sponsor),
        duels: [],
        gain: 0,
      };
    });
    a.pairs.forEach(function (pair, d) {
      var points = [0, 0];
      a.ballots.forEach(function (order, i) {
        var pick = s.votes[i][order.indexOf(d)];
        if (pick === "A") points[0] += 2;
        if (pick === "B") points[1] += 2;
        if (pick === "split") {
          points[0]++;
          points[1]++;
        }
      });
      pair.forEach(function (i, k) {
        var row = s.recap[i];
        var lead = points[k] - points[1 - k];
        var bonus = lead > 0 ? (row.sponsored ? 4 : 2) : lead === 0 ? 1 : 0;
        row.duels.push({
          vs: pair[1 - k],
          points: points[k],
          against: points[1 - k],
          bonus: bonus,
        });
        row.gain += points[k] + bonus;
      });
    });
    s.recap.forEach(function (row, i) {
      if (row.spotlight) {
        row.gain *= 2;
        s.used[i] = true;
      }
      s.scores[i] += row.gain;
    });
    s.phase = "reveal";
  }
  function choices(s, i) {
    if (i < 0 || s.phase === "over" || done(s, i)) return [];
    var a = act(s);
    if (s.phase === "writing") {
      var boosts = s.used[i] ? [false] : s.round === 3 ? [true] : [false, true];
      return boosts.map(function (boost) {
        return {
          decision: {
            type: "write",
            round: s.round,
            spotlight: boost,
            text: a.standIns[i],
          },
          schema: {
            fields: {
              text: {
                kind: "string",
                freeText: true,
                minLength: 1,
                maxLength: a.limit,
              },
            },
          },
          required: true,
          label: boost ? "Spotlight ×2" : "Regular",
        };
      });
    }
    if (s.phase === "voting")
      return ["A", "B", "split"].map(function (pick) {
        return {
          decision: {
            type: "vote",
            round: s.round,
            duel: s.votes[i].length + 1,
            pick: pick,
          },
          label: pick,
        };
      });
    return [
      {
        decision: { type: "ready", round: s.round },
        label: s.round === 3 ? "Final scores" : "Next act",
      },
    ];
  }
  function clean(text) {
    return text.replace(/\s+/g, " ").trim();
  }
  function accepts(s, i, d) {
    if (!d || d.round !== s.round) return false;
    return choices(s, i).some(function (choice) {
      var expected = choice.decision;
      if (d.type !== expected.type) return false;
      if (d.type === "write")
        return (
          d.spotlight === expected.spotlight &&
          typeof d.text === "string" &&
          d.text.length <= act(s).limit &&
          /[^\s\p{C}\p{M}]/u.test(d.text)
        );
      if (d.type === "vote")
        return d.duel === expected.duel && d.pick === expected.pick;
      return d.type === "ready";
    });
  }
  function apply(state, id, d) {
    var i = seat(state, id);
    if (!accepts(state, i, d)) return state;
    var s = JSON.parse(JSON.stringify(state));
    s.serial++;
    if (d.type === "write")
      s.lines[i] = { text: clean(d.text), spotlight: d.spotlight };
    else if (d.type === "vote") s.votes[i].push(d.pick);
    else s.ready[i] = true;
    if (
      s.players.every(function (_, k) {
        return done(s, k);
      })
    ) {
      if (s.phase === "writing") s.phase = "voting";
      else if (s.phase === "voting") score(s);
      else if (s.round === 3) s.phase = "over";
      else {
        s.round++;
        reset(s);
      }
    }
    return s;
  }
  function project(s, id) {
    var i = seat(s, id);
    var a = act(s);
    var view = {
      players: s.players,
      me: i,
      serial: s.serial,
      phase: s.phase,
      round: s.round,
      prompt: a.prompt,
      limit: a.limit,
      sponsor: a.sponsor,
      scores: s.scores,
      used: s.used,
      locked: s.players.map(function (_, k) {
        return done(s, k);
      }),
      recap: s.recap,
    };
    if (i >= 0 && s.phase === "writing") view.mine = s.lines[i];
    if (s.phase === "voting") {
      if (i >= 0 && !done(s, i)) {
        var position = s.votes[i].length;
        var pair = a.pairs[a.ballots[i][position]];
        view.duel = {
          number: position + 1,
          total: a.ballots[i].length,
          A: s.lines[pair[0]].text,
          B: s.lines[pair[1]].text,
        };
      } else {
        view.gallery = a.gallery.map(function (k) {
          return s.lines[k].text;
        });
      }
    }
    if (id === null) {
      var spectator = {
        title: "Writers and votes",
        rows: s.players.map(function (p, k) {
          var line = s.lines[k];
          var text = line
            ? (line.spotlight ? "×2 · " : "") + line.text
            : "Writing";
          var votes = s.votes[k].map(function (pick, j) {
            var duel = a.pairs[a.ballots[k][j]];
            var left = s.players[duel[0]].name,
              right = s.players[duel[1]].name;
            return pick === "split"
              ? left + " = " + right
              : pick === "A"
                ? left + " > " + right
                : right + " > " + left;
          });
          return [
            p.name,
            text + (votes.length ? " · Votes · " + votes.join(", ") : ""),
          ];
        }),
      };
      return {
        view: { ...view, spectator },
        agentView: { ...agentView(view), spectator },
      };
    }
    return { view: view, agentView: agentView(view) };
  }
  function agentView(v) {
    var poll = {
      phase: v.phase,
      round: v.round,
      prompt: v.prompt,
      me: v.me,
      cast: v.players.map(function (player, i) {
        return {
          seat: i,
          name: player.name,
          score: v.scores[i],
          used: v.used[i],
          locked: v.locked[i],
        };
      }),
    };
    if (v.phase === "writing") {
      poll.limit = v.limit;
      if (v.mine) poll.mine = v.mine;
    }
    if (v.sponsor) poll.sponsor = v.sponsor;
    if (v.duel) poll.duel = v.duel;
    if (v.gallery) poll.gallery = v.gallery;
    if (v.recap) poll.recap = v.recap;
    return poll;
  }
  function opportunities(s, id) {
    var i = seat(s, id);
    if (i < 0 || s.phase === "over") return [];
    var options = choices(s, i);
    var chat = {
      channels: ["room"],
      defaultChannel: "room",
      memberships: [],
      canSend: s.phase === "reveal",
    };
    if (!options.length)
      return [
        {
          id: "wait",
          kind: "wait",
          decision: { type: "none" },
          chat: chat,
          prompt:
            s.phase === "writing"
              ? "Line locked. Waiting for the cast."
              : s.phase === "voting"
                ? "Ballot complete. Waiting for the reveal."
                : "Ready. Waiting for the cast.",
        },
      ];
    var key = [s.round, s.phase, i, s.votes[i].length].join("-");
    var writing = s.phase === "writing";
    var voting = s.phase === "voting";
    return [
      {
        id: key,
        kind: "turn",
        chat: chat,
        prompt: writing
          ? (s.round === 2
              ? "Give this a funny title."
              : "Write a funny line.") +
            " Limit " +
            act(s).limit +
            "."
          : voting
            ? "Pick the funnier line or split the points."
            : "Ready to continue?",
        decision: { type: "choose", options: options },
        deadline: {
          id: key,
          timeoutMs: writing ? 75000 : 18000,
          onExpire: options[voting ? 2 : 0].decision,
        },
      },
    ];
  }
  function outcome(s) {
    if (s.phase !== "over") return null;
    var best = Math.max.apply(null, s.scores);
    var ids = s.players
      .filter(function (_, i) {
        return s.scores[i] === best;
      })
      .map(function (p) {
        return p.id;
      });
    return ids.length === s.players.length
      ? { type: "draw", summary: "All tied at " + best }
      : { type: "winners", playerIds: ids, summary: best + " points" };
  }
  return {
    rules: { visibility: "viewer-specific" },
    setup: setup,
    project: project,
    opportunities: opportunities,
    outcome: outcome,
    apply: apply,
    validate: function (s, id, d) {
      return accepts(s, seat(s, id), d)
        ? { ok: true }
        : {
            ok: false,
            error: "Enter a line within the limit or use the current ballot.",
            code: "invalid_choice",
          };
    },
  };
})();
export default GameLogic;
