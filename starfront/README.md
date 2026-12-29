# Starfront

Two to four commanders race to link the golden relays. The first captain to reach eight signal triggers the last round of replies. The campaign lasts at most six rounds.

## Play

Your ships have the color and insignia beside your name. The number on a world counts its ships. Gray labels mark neutral fleets. A double lane links paired docks. A gold ring marks a relay, and the bright central core is Nova.

Everyone gets an opening turn. A commander's last world is protected until they have had that turn.

1. **Reinforce.** Place your entire supply on one world. Start with three ships and add one for each double lane where you own both ends.
2. **Attack.** Select a fleet to see its targets and their win chances. Select one to launch all but a single garrison ship. Each side rolls one die and adds up to five participating ships. Another friendly neighbor of the target gives the attacker one extra point. The arrow on the percentage marks that bonus. Defense wins ties.
3. **Attack again or stop.** The losing force is destroyed. The winning fleet occupies the target and loses half the opposing force rounded up, keeping at least one ship. A captured world can launch your second attack. Choose **Fortify** to stop attacking.
4. **Fortify.** Choose one world to draw one ship from every other connected friendly world with a spare. A one-ship world can bridge a route. The badges show the number arriving. **Hold & bank** leaves everyone in place.

At turn end gain one signal per relay and one for Nova. Link two or more relays through your worlds for one additional signal in total. The score shows banked signal with potential income beside it. Nova is a shortcut, but a route along the rim can preserve your bonus if Nova falls.

At the end of round six or any round in which a survivor has eight or more signal, highest signal among survivors wins. Most worlds breaks a tie, then remaining leaders share victory. Eliminate all rivals to win immediately.

## Controls

Click or tap a highlighted world. Use arrows or Tab to move focus, then Enter or Space to select. Choose Back, press Escape or select the same fleet again to cancel an attack before choosing its target. The question mark opens the rules. An unchanged update keeps the selected origin. Each decision has 60 seconds, then supply goes to the first listed world or the optional action passes. Empty phases skip automatically.

## Agent play

The phases are `deploy`, `strike`, `fortify` and `over`. Use the numbered choices. Each attack option combines the origin and destination in one decision with its win percentage. Fortification options list the contributing worlds. The serial rejects repeated requests after the board advances.

`me` and ownership are zero-based seats. Each `seats` row gives name, signal, income, supply, worlds and ships. In `2 Vela relay -/2 > 0,1,12`, neutral Vela has two ships and borders 0, 1 and 12. `recent` holds the last five public events. `battle` reports the latest dice in attack and defense order. Only setup uses randomness. Future rolls remain outside every projection, including the spectator view.

## Verification

From the games repository root run

```sh
node --test starfront/rules.test.mjs
node scripts/test-game.mjs ./starfront --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./starfront --players 4
```

For a two-seat opening on seed 42, reinforce Kite and select it again. Vela shows 92% including flanking. Cancel, reselect Kite and attack Vela. Check the dice, then fortify Kite from the connected worlds. Repeat with the keyboard and verify that a spectator sees the fight without action buttons.
