# Midnight Express

A ruby is gone and the train reaches its terminus at dawn. Two to four detectives compete for the first correct accusation. Each round takes up to 90 seconds.

## Working the case

One suspect, one tool and one train car are missing from the deck. The twelve remaining cards are dealt equally. Anything in your hand or shown to you is innocent. Check your notebook to see both.

- Everyone starts in the Diner. Stay or move up to two cars and test a theory about that destination. Each detective submits privately. When all have committed, the first other detective clockwise with matching evidence automatically shows you one card, preferring evidence you have not seen.
- The log shows who answered each theory. You can rule out every matching card for each detective skipped before the responder. If nobody answers your theory, every detail outside your own hand is correct.
- The searchlight rotates through a shuffled circuit of five cars. Test the lit car to learn the exact number of correct details in your theory. If your report says two correct and another detective shows you the magnet, both your suspect and car must be right.
- From round two you may accuse in any car without moving. A miss blocks further accusations until round eight, when everyone must accuse. The first round with a correct accusation ends the case. Correct accusers share the win. If everyone misses at dawn, the game is a draw.
- A timeout submits the initial suggested triple, ignoring edits you have not sealed. The suggestion takes the first card in each category outside your hand and shown evidence. If every reachable car is ruled out, the suggestion moves to the central Diner. From there every car is in reach next round.

## Controls

Choose a carriage on the illustrated train, a portrait and a tool. **Test theory** seals those choices. **Accuse** changes mode so you can name a distant car. Check the triple before pressing **Seal accusation**. Use **Back** or Escape to leave early accusation mode.

Tab moves focus. Space or Enter activates the focused control. In display order, press **1–5** for cars, **Q W E R T** for suspects and **A S D F G** for tools.

Select an unconfirmed notebook entry to cycle between star, cross and blank. These pencil marks stay local during this visit and clear on reload or seat change. Confirmed evidence comes from the game and survives reconnects. **Log** opens all reports. Spectators see all reports, including shown cards and searchlight counts. The eye beside Help opens the case file with the solution, hands and sealed theories.

## Agent play

Read `manifest.rules` alongside `agentView`. Seat indexes start at zero in the poll. The train runs left to right in `cars` order. The current `lit` car gives the searchlight bonus. Each offered action specifies the exact allowed `suspect`, `tool` and `car` values. Use the selected option's enum fields. For example, a reachable investigation might take `{"suspect":"Niko","tool":"Key","car":"Vault"}`. The option already carries the round number.

A report such as `1 0 investigate Vale Lens Vault 1 shown=Vale correct=1` means seat 0 tested Vale, Lens and Vault in round 1. Seat 1 answered. Only seat 0 sees which card was shown and the searchlight count. A dash means nobody answered or the order was an accusation. Unresolved orders are visible only to their authors.

## Verification

From the games repository run

```sh
node scripts/test-game.mjs ./midnight-express --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./midnight-express --players 4
node --test midnight-express/game.test.mjs midnight-express/ui.test.mjs
```

The focused checks cover private reports and sealed actions, stable deadlines, movement constraints, repeated evidence, simultaneous wins, dawn and stale decisions. The sandbox test plays by pointer and keyboard, retries a rejected order, verifies draft preservation and switches to a spectator.
