# LiarLiar

Two to eight people play five simultaneous rounds. Write a convincing false
answer, then try to spot the truth among the other answers. Earn 500 for a
correct vote and 250 for each person your bluff fools.

## Round lifecycle

| Phase | What happens |
| --- | --- |
| Writing | Submit 1–36 characters. Leading and trailing whitespace are removed. The answer must differ from the truth after case and whitespace normalization. |
| Voting | Everyone sees the same shuffled anonymous ballot. Your own entry is ineligible. One house bluff is added. Equal bluffs share a slot and each author earns the full reward. |
| Results | Reveal the truth, vote counts, authors and score changes. Everyone can press Next round immediately. Outstanding ready decisions time out after 6.5 seconds. |
| Over | Show the final ballot and totals. Highest score wins, with shared first place or a draw if everyone ties. |

Each writing and voting decision has a 60-second fallback. A submitted player
waits without resetting anyone else's deadline. The [rules](./game.js)
select five different prompts in setup, shuffle the ballot order and keep
a private bank of plausible fallback bluffs. Only the writer sees their
own text before voting. `project` omits authors, truth flags and vote records
until the reveal, including for spectators and agents.

The [renderer](./index.html) keeps a live input mounted while the rest of
the table submits. `lineup` can replace the scoreboard independently.
Press **Enter** or select **Lock in bluff** to submit through the same
validation path inside the sandbox. Enter during text composition confirms
the candidate. Holding Enter never repeats a submission. A second activation
of the same draft is ignored for 1.5 seconds while the game waits for a
response. Editing the text allows an immediate retry.
`ballot` joins legal decisions to answer IDs and escapes all user text.
The reveal plays once per phase change through the [Arcade helpers](../scripts/ARCADE.md).
The mascot and answer tickets are inline SVG and HTML.

## Adding prompts

Each deck contains a category, an answer pool, and question/answer pairs.
Use a single unambiguous answer, keep the question short and use the same
style for all choices. Include at least ten distinct plausible answers per
deck so eight fallback lies and the house slot can all differ from the truth.
Changing the number or order of entries changes seeded deals. Keep old match
revisions available when publishing a new set.

Selected fact checks for the trickier clues

- [San Diego Zoo on flamingo crop milk](https://animals.sandiegozoo.org/animals/flamingo) and [Monterey Bay Aquarium on octopus suckers](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/giant-pacific-octopus)
- [NASA on blue Martian sunsets](https://science.nasa.gov/solar-system/planets/mars/what-does-a-sunrise-sunset-look-like-on-mars/) and [shuttle potato seedlings](https://www.nasa.gov/technology/tech-transfer-spinoffs/at-home-nasa-spinoffs-create-a-breath-of-fresh-air/)
- [USDA on the alligator pear](https://agresearchmag.ars.usda.gov/2008/aug/avocados)
- [Stats NZ on sheep numbers](https://www.stats.govt.nz/news/fewer-sheep-and-dairy-cattle-in-2022/), [Agriculture Canada on the maple syrup reserve](https://agriculture.canada.ca/sites/default/files/documents/2026-06/maple-report_2025_rapport-erable_v1-eng.pdf#page=4) and [Visit Finland on the race in Sonkajärvi](https://www.visitfinland.com/en/articles/five-events-in-lakeland-to-experience/)

From the games root, run `node --test scripts/test-arcade.mjs` and
`node scripts/test-game-ui.mjs ./liarliar --players 8`. Try typing a long
bluff while another seat submits, and verify the caret stays in place.
