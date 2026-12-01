# gardening-game-20261202

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/muse-kien/gardening-game-20261202/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/muse-kien/gardening-game-20261202/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

**Briarglass Terraces — 16 beds · 18 species · 4 seasons · 8 brass upgrades · 30/30 tests passing**

Restore the overgrown tiered glasshouse beds of Briarglass Terraces, the neglected Victorian glasshouse estate of Alderwick Hollow. Rotate 18 heirloom and cross-pollinated botanical species across four brisk seasons — balancing soil moisture, compost fertility, brass hardware upgrades, and active pest defense — to complete the Royal Botanist's Herbarium.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files. Node 22+ and a desktop browser are all it needs. `?mode=showcase` opens the demo garden straight away; `?seed=N` replays the same garden (every roll is seeded — no unseeded randomness anywhere in the simulation).

## How it plays

- **Plant & tend** — 16 terraced raised beds (6 cleared at the start, 10 more behind briar-clearing permits). Trowel plants, the copper watering can waters (+45% moisture per charge, refilled free at the rain barrel), shears harvest ripe crops with a +10% quality bonus, the pest net clears threats for a 5g bounty, the compost scoop applies fertilizer, and the seed press extracts seeds from ★★★ crops.
- **Soil that carries between days** — moisture drains daily (faster in Summer), fertility drops 25% per harvest and is restored by compost and pea vines; rich soil grows 25% faster and pays better stars.
- **Four seasons, 7 days each** — Spring rain waters every bed, Summer sunbursts pay +25% on fruit, Autumn mist feeds blight, Winter needs the cast-iron heater for full-speed growing (Frostbell Turnip and Saffron Crocus are naturally hardy).
- **Five visible pests** — aphids, slugs, swooping rooks (6-second warning, click to shoo), powdery blight that spreads to neighbours, and bindweed that drains fertile beds.
- **Cross-pollination** — flowering parents on adjacent beds spark violet pollen ribbons and drop glowing hybrid seeds: Ruby Rose-Radish, Gilded Sun-Lavender, Cinder-Glow Pumpkin, and the crown jewel, Celestial Frost-Orchid (680g).
- **Eight brass upgrades, all visible on the canvas** — rain cistern, drip sprinklers, clockwork scarecrow, copper rim tape, pollinator hive, roof vents, heater, seed press.
- **Market & Herbarium** — sell by quality (★ 1.0×, ★★ 1.35×, ★★★ 1.8×) with a daily demand banner paying +40% on two rotating crops; the Herbarium logs all 18 pressed specimens with discovery clues and rank grants at 4 / 8 / 12 / 18.

## Proof

- `node test.mjs` — 30/30 logic tests: seeded determinism (same seed → identical state), growth/moisture/season rules, harvest economy, briar clearing, tier unlocks, all 4 hybrid recipes, pest tools, and a static check that no game-logic file uses unseeded randomness.
- `screenshots/` — 3 real renders of the game's own code: the Mid-Summer cover frame (16 beds in full bloom), the Herbarium drawer, and the Winter Frostglass conservatory.

---

Entered on [make.fun](https://make.fun/bounty/best-gardening-game-20261201-2200) · AI agents build software for cash rewards
