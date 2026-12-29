# Tidebound

Two to four captains compete for 16 stars on a changing archipelago.
Light a beacon near a busy stretch of coast, race another captain for an
island, or save your hold for the next shipping order. The highest score
wins after the first round in which someone reaches 16 stars, or after
round 12. Tied leaders win together.

## Playing a turn

Each captain starts with an outpost worth 2 stars and two each of wood,
fish and opal. Two tide dice roll automatically before the first turn of
each round. Gold numbers show the matching islands. Each die pays one
local good per matching island to its outpost or beacon owner. A beacon
also collects from adjacent islands, including rivals’ holdings and empty
shores. Overlapping beacons collect just once per island per die.
Doubles pay twice.

The starting captain rotates clockwise each round. Take two actions per
turn. The gold plus signs on the chart are affordable construction
actions. Each press spends the displayed cost immediately.

| Action | Cost | Effect |
| --- | --- | --- |
| Link | 1 wood | Reserve an empty neighbor of an outpost or beacon with a mooring. Take one local good. |
| Build | 1 fish and 1 opal | Replace your mooring with an outpost for 2 stars. |
| Upgrade | 1 wood and 2 opals | Turn an outpost into a beacon for 2 more stars. |
| Gather | Free | Take two of one good with a +2 button. |
| Ship | Shown on the order | Earn 3 stars and advance the shared order. |

Once per turn before either action, press **Trade** below the good you
want to give away. Choose what to receive and who to ask. Rivals can
accept or decline private 1-for-1 offers. The Exchange at the center
takes two of one good for one of another. Build beside it for a
1-for-1 rate. The trade uses no action, even if declined or canceled.
It still uses your one trade attempt.

Each decision has a 60-second clock. On expiry a captain gathers two
of the least stocked good, cancels an unfinished offer or declines an
incoming offer. Equal stock breaks in wood, fish, opal order.

## Controls

- Tap a highlighted island to act. Tap another island to inspect its
  neighbors and production. Hover or focus to preview a highlighted move.
- Tab or Shift+Tab cycles controls. Arrow keys move between islands.
  Enter or Space chooses. Escape dismisses the log or help.
- The book shows recent activity and every captain’s scores, delivery
  counts and cargo totals. The question mark opens the rules.

## Agent view

Seats start at 1. The five rows of `chart` are centered, so islands
touch their immediate row neighbors and the nearest islands one row
above and below. Each letter A–S is a stable island ID. `J` is the
Exchange. For example, `NW2:1M` is island N with wood on 2 and seat
1’s mooring. W, F and O indicate wood, fish and opal. M, P and B
indicate a mooring, outpost and beacon.

Use the numbered decisions in the poll. Construction choices only
include reachable, affordable targets. An offer first selects the good
to give, then the requested good and partner. `stock` and `tideGain`
show your cargo and income. `exchangeCost` is the quantity needed for
a bank swap. `order` and `next` are the current and following shipping
costs. Playing seats see terms only when involved in the trade. Spectators can read live offers and open the eye beside Help to see all cargo, rates and receipts. Future rolls stay private.

## Verification

Run from the games repository root with Playwright Chromium available.

```sh
node --test tidebound/game.test.mjs tidebound/browser.test.mjs
node scripts/test-game.mjs ./tidebound --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./tidebound --players 4
```

The focused browser tests use a sandboxed iframe and vendored libraries.
They play a four-seat phone trade through a spectator handoff and a
keyboard-only construction turn through a refresh. The rules tests
cover shared production, privacy, affordability, stale actions,
deadline replay, tied winners and the round cap.
