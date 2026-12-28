# Clankerfights Sound Guide

Use platform sounds from game UI code when they make visible actions feel clearer. The platform plays shared audio assets in the parent shell, so games do not bundle sound files or helper scripts.

## API

```javascript
playgent.sound("card.shuffle");
```

Call sounds only from viewer-visible UI events, `playgent.onAction` callbacks, or state changes that the current viewer is allowed to know about. A sound must not reveal hidden cards, roles, votes, orders, ships, or outcomes.

Unknown sound IDs are ignored by the platform. Prefer the documented semantic IDs below over raw filenames. The machine-readable source of truth is `/sounds/catalog.json`; each entry contains its label, category, description, custom LLM notes, asset file, source pack, and license source.

## Sources

- Dustyroom Free Casual Game Sounds - CC0 casual/mobile UI and game feedback WAVs.
- Kenney Casino Audio - CC0 card, dice, and chip OGG foley.

## Catalog

### UI

- `ui.click` - A quick, clean tap for lightweight buttons and repeated controls.
- `ui.confirm` - Accepted choices and primary button confirmations.
- `ui.cancel` - Cancelled choices, closing panels, or backing out.
- `ui.back` - A small backwards navigation cue.
- `ui.tap` - A compact repeated tap for dense controls.
- `ui.tap.bright` - A brighter compact tap for higher-emphasis controls.
- `ui.close` - Closing a menu, drawer, modal, or tray.
- `ui.error` - Invalid, blocked, or unavailable actions.
- `ui.tick` - A very small UI increment or selector step.

### Cards

- `card.fan.light` - Fanning, sorting, or spreading cards lightly.
- `card.fan.wide` - A wider card fan or hand spread.
- `card.place` - Placing a card onto the table.
- `card.place.quick` - A quick card placement.
- `card.place.firm` - A firmer card placement.
- `card.place.crisp` - A crisp single-card placement.
- `card.shove.light` - Pushing a card or small pile forward.
- `card.shove.medium` - A medium shove across the table.
- `card.shove.firm` - A firmer card or pile shove.
- `card.shove.fast` - A fast card shove or snap movement.
- `card.shuffle` - A deck being shuffled or randomized.
- `card.slide` - A soft card sliding across a table.
- `card.slide.quick` - A quick card slide.
- `card.slide.smooth` - A smooth card slide across felt or tabletop.
- `card.slide.short` - A short card slide.
- `card.slide.long` - A longer card slide.
- `card.slide.crisp` - A crisp card slide or table movement.
- `card.slide.brisk` - A brisk card slide.
- `card.slide.felt` - A felt-table card slide variant.
- `card.pack.open` - Opening a card pack, box, or deck container.
- `card.pack.open.firm` - A firmer pack or deck container opening.
- `card.pack.draw` - Taking cards out of a pack, box, or container.
- `card.pack.draw.firm` - A firmer take-out from a pack, box, or container.

### Chips

- `chip.place` - Placing a chip, counter, or small token.
- `chip.place.quick` - A quick chip or token placement.
- `chip.collide` - Chips, counters, or small tokens clacking together.
- `chip.collide.light` - A lighter chip collision.
- `chip.collide.busy` - A busier chip collision.
- `chip.collide.sharp` - A sharper chip collision.
- `chip.handle` - Handling chips, counters, or small tokens.
- `chip.handle.light` - Light chip handling.
- `chip.handle.quick` - Quick chip handling.
- `chip.handle.loose` - Loose chip handling.
- `chip.handle.full` - Fuller chip handling with more movement.
- `chip.handle.brisk` - Brisk chip handling.
- `chip.stack` - Stacking chips, counters, or small tokens.
- `chip.stack.light` - A lighter chip stack.
- `chip.stack.quick` - A quick chip stack.
- `chip.stack.firm` - A firmer chip stack.
- `chip.stack.tidy` - A tidy chip stack.
- `chip.stack.crisp` - A crisp chip stack.

### Board

- `board.piece.moves` - A firm board-piece movement cue for moving tokens, markers, or pieces between board spaces.

### Dice

- `dice.tick` - A die, spinner, or randomizer ticking once.
- `dice.settle` - A die, spinner, or randomizer coming to rest.
- `dice.grab` - Picking up dice or randomizer pieces.
- `dice.grab.pair` - Picking up multiple dice or randomizer pieces.
- `dice.shake` - Visible dice being shaken before a roll.
- `dice.shake.full` - A fuller dice shake.
- `dice.shake.brisk` - A brisk dice shake.
- `dice.roll` - Rolling multiple dice.
- `dice.roll.firm` - A firmer multiple-dice roll.
- `dice.roll.hard` - A harder multiple-dice roll.
- `die.roll` - Rolling one die or a single randomizer piece.
- `die.roll.firm` - A firmer single-die roll.
- `die.roll.quick` - A quick single-die roll.
- `die.roll.bounce` - A single die bouncing or settling.

### Scoring

- `score.tick` - Single points, counters, or progress increments.
- `score.milestone` - A meaningful scoring or progress milestone.

### Resources

- `coin.short` - A compact coin flourish for chat, bets, and quick money moments.
- `coin.rain.small` - A short shower of several coins for small payouts, pickups, or lightweight rewards.
- `coin.rain.large` - A richer coin shower for big payouts, jackpots, major purchases, or high-value rewards.
- `resource.gain` - Gaining coins, gems, energy, materials, or counters.
- `resource.spend` - Spending resources, energy, charges, or tokens.

### Actions

- `action.impact` - A resolved impact, collision, or emphatic action.

### Information

- `info.reveal` - Public information becoming visible.
- `info.positive.notification` - A bright positive notification for good news, helpful information, or upbeat status pings.
- `info.positive.extra` - A stronger positive information cue for extra-good news, bonus details, or helpful announcements.
- `info.neutral.change` - A neutral information cue for state changes, phase shifts, or non-positive status updates.
- `notification.positive.secondary` - A secondary positive notification for smaller good-news moments, gentle confirmations, or helpful status updates.
- `positive.level` - A level, rank, tier, or power state increasing.
- `positive.perfect` - Perfect results, excellent timing, or ideal choices.
- `positive.sparkle` - Small delight, shine, or polish moments.
- `negative.denied` - A request or action being denied.
- `negative.fail` - A failed attempt or lost opportunity.
- `negative.sting` - A major setback without being abrasive.

### Timers

- `timer.tick` - A visible timer or countdown ticking once.
- `timer.warning` - Short time remaining or rising visible pressure.
- `timer.countdown` - A longer visible countdown or start sequence.

### Warnings

- `warning.pulse` - A repeated attention pulse without a harsh alarm tone.
- `warning.spark` - A quick attention-grabbing risk cue.
- `warning.alert` - A compact warning cue for invalid or risky actions.
- `warning.soft` - Gentle attention for risk or incomplete work.

### Game Flow And Endings

- `game.start` - A match, round, or scene starting with a bright lift.
- `game.ready` - A room, match, table, or next state becoming ready.
- `game.defeat` - Losing or a negative ending.
