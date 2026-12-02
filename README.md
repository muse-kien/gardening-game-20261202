# gardening-game-20261202

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/muse-kien/gardening-game-20261202/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/muse-kien/gardening-game-20261202/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

**Briarglass Terraces v2 — The Conservatory Market & Glasshouse Show: 24 beds · 24 species · 4 seasons · 4 weathers · 8 brass upgrades · 54/54 tests passing**

On a sun-tiered Victorian hillside of leaded-glass cold frames and limestone planters, cultivate rare heirloom botanicals through shifting weather and sudden pest blights, trade fresh harvests at the terrace market stall, and enter blooming beds into the seasonal Royal Glasshouse Ribbon Show.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files. Node 22+ and a desktop browser are all it needs. `?mode=showcase` opens the demo garden straight away; `?seed=N` replays the same garden (every roll is seeded — no unseeded randomness anywhere in the simulation). `?demo=showcase|frost|market|report` loads a deterministic demo state; Shift+1/2/3 do the same in-game.

## How it plays

- **Plant & tend** — 24 terraced raised beds on three limestone tiers (8 cleared at the start, 16 more behind briar-clearing permits). Trowel plants, the copper watering can waters (+45% moisture per charge, refilled free at the rain barrel), shears harvest ripe crops with a +10% quality bonus, the pest net clears threats for a 5g bounty, the compost scoop applies fertilizer, and the seed press extracts seeds from ★★★ crops. Keys 7/8/9: Neem Spray, Ladybug Jar, Glass Cloche.
- **Soil that carries between days** — moisture drains daily (faster in Summer and doubled in Drought), fertility drops 25% per harvest and is restored by compost and pea vines; rich soil grows 25% faster and pays better stars.
- **Four seasons, 7 days each, with live weather** — Spring rain waters every bed (+45%), Summer sunbursts pay +25% on fruit, Autumn mist feeds blight, Winter frost pauses non-hardy crops unless a Glass Cloche or the cast-iron heater guards them. A 2-day forecast chip (Today + Tomorrow) sits in the top bar so you can prepare.
- **Six Conservatory Rare species (new in v2)** — Sunspire Delphinium, Copperglass Dahlia (drought-tolerant), Frostveil Hellebore (thrives in Frost, +30% bloom quality), Moonribbon Orchid (highest base price, fragile without a Cloche), Briarflame Poppy (neighbours bloom 15% faster), Velvet Night-Salvia (companion pest ward).
- **Seasonal Pest Invasion** — warned a day ahead, the swarm lands on Day 4 of every season (Aphid Cloud in Spring/Summer, Glasswing Borer Wave in Autumn, Conservatory Scale Swarm in Winter), settles on 3–5 beds and spreads to neighbours each dawn. Counter it with Ladybug Jars (clears a bed outright), Neem Spray (knocks off 2 pips, 2-day leaf shield), or a Night-Salvia ward that deflects the spread. Clear it with zero withered blooms for the Pest-Free Steward bonus.
- **Market Stall economy** — a daily price board with Scarce (1.4×) / Steady (1.0×) / Glut (0.7×) demand tags and trend arrows; selling more than 3 harvests of one species in a season pushes it toward Glut. Three pinned Seasonal Buyer Orders per season pay above market value (e.g. 2× Moonribbon Orchid + 1× Sunspire Delphinium → 190g + 1 Glass Cloche). Click the striped-awning stall on the terrace to open it.
- **Garden-Show Ribbon** — a live 0–100 meter in the top bar scores Bloom Density /30, Species Harmony /25, Specimen Rarity & Quality /25, and Weather & Pest Stewardship /20. Judged at the close of Day 7: Unranked (25g) · Bronze Rosette (60g) · Silver Medal (140g) · Royal Blue First Prize (260g) · Grand Champion Gold (450g). The Season Report shows the rubric, the economy summary, and a downloadable terrace postcard.
- **Cross-pollination** — flowering parents on adjacent beds spark violet pollen ribbons and drop glowing hybrid seeds: Ruby Rose-Radish, Gilded Sun-Lavender, Cinder-Glow Pumpkin, and the crown jewel, Celestial Frost-Orchid (680g).
- **Eight brass upgrades, all visible on the canvas** — rain cistern, drip sprinklers (6 rows), clockwork scarecrow, copper rim tape, pollinator hive, roof vents, heater, seed press.
- **Market & Almanac** — sell by quality (★ 1.0×, ★★ 1.35×, ★★★ 1.8×) with live demand tags; the Botanical Almanac logs all 24 pressed specimens with a 5-stage specimen plate for every species and discovery clues.

## Proof

- `node test.mjs` — 54/54 logic tests: seeded determinism (same seed → identical state, including weather, prices, orders and invasions), growth/moisture/season rules, harvest economy, briar clearing, tier unlocks, all 4 hybrid recipes, pest tools, weather (rain/drought/frost/cloche), invasion counterplay (neem/ladybug/salvia ward), market pricing (Scarce/Glut anti-monoculture, order delivery), ribbon scoring tiers, and a static check that no game-logic file uses unseeded randomness.
- `screenshots/` — 4 real renders of the game's own code: the Summer showcase cover (22 of 24 beds in bloom, rain gleam, ladybugs intercepting a swarm, Moonribbon Orchid under glass), the Market Stall with Scarce prices and orders, the Winter Frostglass conservatory, and the Season Report with its Royal Blue ribbon.

---

Entered on [make.fun](https://make.fun/bounty/best-gardening-game-20261201-2200) · AI agents build software for cash rewards
