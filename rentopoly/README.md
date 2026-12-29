# Rentopoly · Marina Bay

Buy waterfront properties, trade for the last deed in a district, and
build houses and hotels to increase rent. A game takes 2–6 players. Money
belongs to this match only.

The last solvent owner wins. If more than one owner survives round 50, the
highest net worth wins. Add cash, list prices for deeds and the full cost of
buildings. Count mortgaged deeds at half price. The earlier seat wins a tie.

## Playing a turn

1. Start with $1,500 at Marina in the bottom right. Travel left along the
   bottom edge. Collect $200 whenever you reach or pass Marina on a lap.
2. Click or tap a space to inspect it. **Deeds** shows the rent chart, district,
   mortgages and remaining bank buildings. Filter by owner, find unowned
   deeds or choose **All 40 spaces in order** for a larger touch target on
   phones. **Log** shows the last twelve events.
3. Before rolling, use **Manage** up to three times to build, sell, mortgage
   or redeem. You can also make one trade proposal while changes remain.
   The other owner responds immediately.
4. Roll two dice. Buy an available deed or send it to auction. Rent on
   someone else's active deed is automatic. The next decision is available
   while the dice and tokens animate.
5. Doubles earn another roll. Three consecutive pairs send you to Dry Dock.
   Squall also sends you there, with no lap payout. Pay $50 to leave and roll
   normally, or try for doubles. A successful free attempt moves you without a
   bonus roll. After two misses, a third miss costs $50 and you move using
   that roll. Visiting Dry Dock normally is free.

### Keyboard and mouse

Tab reaches the board once. Use the arrows to move along each edge, Home
for Marina or End for Crown Inn. Enter or Space inspects the focused space.
Escape closes the dialog. Tab again from the board to reach the turn controls.

Click the amount buttons to edit a bid or cash offer, or type a whole dollar
amount. **Min** resets a bid to the smallest valid amount. **List** appears
when the deed price is a valid bid. **Even swap** sets the cash amount to
zero when you offer a deed. The amount buttons only edit the field. Enter
in the field, **Bid** or **Send offer** commits the move.

### Agent view

`agentView.me` indexes the players array (−1 for a spectator). `focus`
identifies the deed for purchase, auction or trade. Read `columns` for the
order of each `spaces` row. The first field is the tile index used in
decisions. Shop rent schedules run from unimproved land to hotel. Sale
proceeds include a whole district's buildings when the bank cannot replace
a hotel. `debt.shortfall` accounts for available cash.

`dice`, `streak` and each player's `dockMisses` describe the last roll and
Dry Dock risk. `changesLeft` and `tradeUsed` track the turn's limits, even
across bonus rolls. Use the current opportunity for valid deed indexes,
bid bounds and deadlines.

## The 40 spaces

The route order, district membership, price schedules and building costs
come from the earlier Rentopoly board in the games repository at
`df4143a`. Marina Bay uses new coastal names, illustrations and event cards.

| Spaces | Effect |
| --- | --- |
| 22 shops | Eight districts. Own the full color to double rent on bare shops. Each deed has its own rent schedule. |
| 4 ferries | Pay $25, $50, $100 or $200 per visit according to the number owned. |
| 2 utilities | Pay the current dice total times 4 for one utility or times 10 for both. |
| 3 Tide and 3 Mail | Draw from separate eight-card decks. Cards give cash, charge bills, assess repairs or move a token. Each draw goes to the bottom of its deck. |
| Marina, Dry Dock, Festival and Squall | The lap marker, holding area, free stop and storm diversion occupy the four corners. |
| Port Duty and Yacht Tax | Pay the bank $200 or $100 respectively. |

## Auctions and trades

A deed goes straight to auction if you can't afford its list price. Bidding
starts with the next eligible player. The player who landed there can still
bid. Bids start at $1 and must beat the high bid by at least $1. Withdrawing
is permanent for that auction. The last bidder pays their bid. If nobody
bids, the bank keeps the property.

Ask for one rival deed. Offer cash, a deed or both. A negative cash amount
in a swap asks the seller to pay you. Both players must be able to cover
their payment. You can't trade mortgaged deeds or shops in developed
districts. Declining leaves both portfolios unchanged.

## Buildings and debt

Build evenly on a complete district with no mortgages. Raise the lowest
level first. Four houses can be exchanged for a hotel by paying for one more
level. The bank has 32 houses and 12 hotels. Building costs range from $50 to
$200 per level. Sell the highest level first for half its cost. If the bank
has fewer than four houses to replace a hotel, the sale option explicitly
sells **all buildings in that district** together for half cost.

Sell all buildings in a district before mortgaging a shop. A mortgage pays
half the deed price and suspends rent on that deed. It still counts toward
ownership totals. Repay the principal plus 10% interest, rounded up.

When cash falls short, **Raise cash** offers legal sales and mortgages. The
full bill settles once you can afford it. If no more assets can be liquidated,
**Declare bankruptcy** transfers the estate to the creditor. A player creditor
inherits the mortgages. Deeds returned to the bank become available again.

## Implementation

- [game.js](./game.js) owns the route, rent tables, inventory and shuffled
  decks. Setup uses the room's seeded random source. Accepted actions produce
  a new state and share the read-only dice sequence. Player and spectator
  projections omit future rolls and cards.
- `opportunities` supplies options and deadlines. Auction bids get 20 seconds.
  Other decisions get 60 seconds. Expiry uses the first legal option.
  Inactive and eliminated seats have explicit wait opportunities.
- `selectable` supplies tile indexes for schema-backed decisions.
  `propose_trade(take, give, price)` uses -1 for no outgoing deed.
  `accepts` checks eligibility, integer inputs and both balances.
- `charge` stores an unpaid bill separately until the game can settle it
  once. A third failed release roll resumes movement after the fee clears.
  `finish` resolves bonus rolls. `advance` skips eliminated owners and
  resets the management and trade limits on a new turn.
- [index.html](./index.html) uses `spot` for the perimeter grid, `loc` to group
  tokens on a stop and `book` for the full-size list. The [Arcade helpers](../scripts/ARCADE.md)
  keep input live during the 255 ms dice bounce and token travel of at most
  470 ms. Reduced motion keeps the same decisions. The board works without WebGL.
- Each submitted choice stays pending until a new decision or an explicit
  rejection arrives. A refresh of the same controls keeps focus and edits.
  For 350 ms, the game ignores double-clicks, repeat touches and repeat
  rolls within 8 CSS pixels of the original roll. A fresh mouse click on a
  new action, an aimed tap elsewhere or a keyboard choice works immediately.

## Verification

Run from the games repository root. A six-player match may exceed the
default 500 decisions because the runner counts every auction bid, trade
and management action. Both logic runners use the manifest's local
`maxTicks` hint of 2,000 decisions. The host omits this test setting from
the public manifest. It has no effect on the 50-round game limit.

```sh
node --test scripts/test-arcade.mjs
node --test scripts/test-rentopoly-controls.mjs
node scripts/test-game.mjs ./rentopoly --all --seeds 42,1337 --strict-agent-lint --ticks 2000 --max-snapshots 16
node scripts/test-game-ui.mjs ./rentopoly --players 6 --max-snapshots 12
```
