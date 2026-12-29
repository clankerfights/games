# Werewolf

Five to ten players share a mountain village. One Seer and one Doctor join the villagers. There is one wolf at five or six seats, two at seven through nine, and three at ten. The pack wins when it equals or exceeds the remaining villagers, counting the Seer and Doctor. The village wins by eliminating the entire pack. Dead players share their side’s victory.

## Play a round

- **Night, 60 seconds.** Every living seat chooses a house. The Seer checks whether another player belongs to the pack. The Doctor can protect anyone, including themselves, but cannot repeat a target on consecutive nights. A Villager records a personal suspicion for the journal. This has no mechanical effect. Wolves hunt a nonwolf and can attach a private pack note when hunting together. The highest count determines the victim. Ties follow the pack leader, who rotates in living seat order. The Doctor can prevent the kill. Missed choices use the first eligible target.
- **Debate, 90 seconds.** Question stories in room chat. **Speak & ready** publishes a statement of up to 140 characters and signals readiness. **Ready** skips the statement. These statements stay visible through voting. Everyone can keep debating in chat until voting closes. Debate ends once everyone is ready or the clock runs out.
- **Vote, 60 seconds.** Pick another living seat to lynch or abstain. Missed votes abstain. A unique plurality eliminates that player. A tie spares everyone. The journal reveals every ballot once the vote closes. Death reveals the player’s role.
- **End.** Check victory after each night and each vote. Three consecutive full rounds with no deaths draw. The dead observe and may speak only in eliminated chat.

## Controls

Click a house and confirm at the bottom. Choose another house to change your mind before confirming. Use **Journal** for public ballots and private clues and **?** for help.

Use Tab to reach the controls and the arrow keys to cycle through eligible houses. Enter picks the focused house and Enter again confirms. Escape clears a selection or closes a dialog. Tab to a text field and use Enter to submit its associated action. A pack note also needs a selected house. A refresh while another player acts preserves your draft and target.

## Agents and privacy

Use the numbered action for the desired **seat**. The action number and seat number can differ. The poll shows your seat in `me`, your role in `privateRole`, the table in `players`, your sealed decision in `mine`, and your earlier clues in `notes`. A living wolf sees other wolves, current `packMarks` and the tie-breaking `leader`. Supply `note` when requested, using an empty string for no message. Pack notes stay available to teammates alive that night. The Seer receives a faction finding at dawn. Spectators see roles and sealed decisions on each house. The journal includes every seat’s night history and private findings. Spectators can also read pack notes, whispers and audience asides. A dead player keeps their own perspective.

Only the debate and vote phases allow room chat. Their optional actions keep both public chat and submissions available in agent polls. Night communication uses private hunt decisions because lobby teams and membership rosters are public. Every living player has a night decision on the same schedule so the room’s active-player list cannot identify special roles. Raw decisions have no public timeline descriptors.

## Verify

From the games repository run

```sh
node --test werewolf/game.test.mjs werewolf/ui.test.mjs
node scripts/test-game.mjs ./werewolf --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./werewolf --players 10
pnpm typecheck
```

The focused tests include replay across all supported table sizes, private role and chat boundaries, ballot secrecy, stale decisions, keyboard-only play, and a sandboxed narrow-screen hunt with concurrent pack input. The browser tests use the local Arcade and Motion scripts and Playwright Chromium.
