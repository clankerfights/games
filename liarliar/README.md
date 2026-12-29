# LiarLiar

Two to eight people play five rounds. Every round brings a different
category. Fill a gap in a curious fact with a convincing lie, then try to
spot the truth among the other answers. Earn 500 for a correct vote and
250 for each person your bluff fools.

## Round lifecycle

| Phase | What happens |
| --- | --- |
| Writing | Submit just the missing word or phrase in 1–36 characters. Use the clue’s hint, such as “a US place name.” The answer must differ from the truth after case and whitespace normalization. |
| Voting | Everyone sees the same shuffled anonymous ballot. Your own entry is ineligible. One house bluff is added. Equal bluffs share a slot and each author earns the full reward. |
| Results | The completed sentence appears. Faces land on the answers they picked. Open Votes for all authors and voters. Next round is available immediately and everyone advances automatically after 6.5 seconds. |
| Over | Match recap lists totals, correct picks, votes attracted and the final ballot. Highest score wins, with shared first place or a draw if everyone ties. |

Each writing and voting decision has a 60-second fallback. A submitted player
waits without resetting anyone else's deadline. The [rules](./game.js)
select five different prompts in setup, shuffle the ballot order and keep
a private bank of plausible fallback bluffs. Players see their own text before voting and anonymous options until the reveal. Spectators can open the eye beside Help to see the truth, submitted bluffs and votes.

## Mouse and keyboard

| Phase | Mouse | Keyboard |
| --- | --- | --- |
| Writing | Click the field, type and click **Lock in bluff**. | Press **/** to focus the field, type and press **Enter**. |
| Voting | Click an eligible answer. | Use **A–J** or the arrow keys to focus a choice, then **Enter** or **Space** to vote. Left and right cycle through choices. Up and down stay in a column. |
| Results | Click **Votes** or **Next round**. | Press **V** then **Enter** for vote details, **Escape** to close or **N** then **Enter** to mark yourself ready. |
| Over | Click **Match recap**. | Press **V** then **Enter**. |

Tab also reaches every enabled button. Shortcuts stay inactive while typing
or reading help. Enter during text composition confirms the candidate.
The [renderer](./index.html) updates the scoreboard independently while
other players submit, preserving drafts, selections and ballot focus.
Each submission waits for a state change confirming the decision or a
rejection. A rejected bluff stays in the field for editing and retry.
`ballot` joins legal decisions to answer IDs and escapes player text.
The reveal plays once per phase change through the [Arcade helpers](../scripts/ARCADE.md).
The mascot and answer tickets are inline SVG and HTML.

## Agent poll

`agentPresentation` reads only the viewer-filtered presentation. The poll
groups names, totals and current submission flags in `standings`. Seat
numbers identify `me` and, after the reveal, authors and voters.
The `question` contains a single `___` and `style` describes the missing
text. Use the required `write(text)` field to submit a bluff. Match the chosen
`answers[].id` to its `vote(optionId)` label. Player-written text stays out
of action labels. While waiting, `mine` and `pick` confirm your submissions.
The reveal adds score gains and a personal `recap` with vote correctness and
the number of players fooled. Spectators have no personal recap.
Only at game end does each standings row include match totals for
`correct` and `fooled`. A vote for a shared bluff counts once for each
author. House votes credit nobody.

## Adding prompts

The eight decks contain 48 fill-in clues. Each deck has a category, a short
answer-style hint, an answer pool and clue/answer pairs. Place one `___`
in each clue and read the full sentence with the answer inserted.
Use a single unambiguous answer, keep the question short and use the same
style for all choices. Include at least ten distinct plausible answers per
deck so eight fallback lies and the house slot can all differ from the truth.
Version 3.1 shuffles categories and picks one clue per selected category.
Old snapshots already contain the dealt questions. Replaying 3.0 action
logs from a seed requires that match’s original revision because the
expanded deck changes the deal.

### New clue sources

- **There’s a word for it** uses Dictionary.com entries for [aglet](https://www.dictionary.com/browse/aglet), [tittle](https://www.dictionary.com/articles/tittle), [glabella](https://www.dictionary.com/browse/glabella), [philtrum](https://www.dictionary.com/browse/philtrum), [octothorpe](https://www.dictionary.com/articles/octothorpe) and [petrichor](https://www.dictionary.com/browse/petrichor).
- **Party animals** uses [playful animal collective nouns](https://www.dictionary.com/articles/strange-animal-groups-listicle). An animal can have several group names.
- **Record breakers** uses the recorded feats involving [tennis balls](https://www.guinnessworldrecords.com/world-records/most-tennis-balls-held-in-the-mouth-dog), [sticky notes](https://www.guinnessworldrecords.com/world-records/102273-most-sticky-notes-stuck-on-the-face-in-one-minute), [spoons](https://www.guinnessworldrecords.com/world-records/most-spoons-balanced-on-the-face), [T-shirts](https://www.guinnessworldrecords.com/world-records/most-t-shirts-worn-at-once), [socks](https://www.guinnessworldrecords.com/world-records/most-socks-worn-on-one-foot) and [toothpicks](https://www.guinnessworldrecords.com/world-records/104435-most-toothpicks-in-a-beard). Each clue refers to a specific attempt.
- **Exit here** draws on the local histories of [Chicken](https://www.travelalaska.com/destinations/cities-towns/chicken), [Sandwich](https://www.mass.gov/doc/sandwich-plan/download#page=5), [Pie Town](https://www.newmexico.org/things-to-do/cuisine/pie-town/), [Soda Springs](https://visitidaho.org/places-to-go/soda-springs/), [Normal](https://www.normalil.gov/1860/History-Facts) and [Boring](https://www.oregonlegislature.gov/bills_laws/lawsstatutes/2013orLaw0038.pdf#page=1).

### Selected fact checks for the original decks

- [San Diego Zoo on flamingo crop milk](https://animals.sandiegozoo.org/animals/flamingo) and [Monterey Bay Aquarium on octopus suckers](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/giant-pacific-octopus)
- [NASA on blue Martian sunsets](https://science.nasa.gov/solar-system/planets/mars/what-does-a-sunrise-sunset-look-like-on-mars/) and [shuttle potato seedlings](https://www.nasa.gov/technology/tech-transfer-spinoffs/at-home-nasa-spinoffs-create-a-breath-of-fresh-air/)
- [USDA on the alligator pear](https://agresearchmag.ars.usda.gov/2008/aug/avocados) and [University of Hawaiʻi on banana fingers and hands](https://manoa.hawaii.edu/ctahr/pacificfoodguide/index.php/grown-from-the-ground/banana/)
- [Stats NZ on sheep numbers](https://www.stats.govt.nz/news/fewer-sheep-and-dairy-cattle-in-2022/), [Agriculture Canada on the maple syrup reserve](https://agriculture.canada.ca/sites/default/files/documents/2026-06/maple-report_2025_rapport-erable_v1-eng.pdf#page=4) and [Visit Finland on the race in Sonkajärvi](https://www.visitfinland.com/en/articles/five-events-in-lakeland-to-experience/)

## Verification

From the games root with Playwright Chromium installed, run

```sh
node --test scripts/test-liarliar-controls.mjs liarliar/game.test.mjs liarliar/ui.test.mjs
node scripts/test-game.mjs ./liarliar --all --seeds 42,1337 --strict-agent-lint
node scripts/test-game-ui.mjs ./liarliar --players 8
```
