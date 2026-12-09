# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Nuzuli/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Nuzuli/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A radar for token launches that have not happened yet. It reads the sealed DefiLlama snapshot once, prices every pre-token protocol from the market caps of the protocols that already trade in its own category, and ranks 198 of them by implied value: all 40 watchlist protocols, plus 158 early finds below the $50M floor that pass the same hygiene rule. The 416 protocols that already trade are never ranked; they are the yardsticks the prices come from.

**How the ranking works:** implied value = TVL × category peer multiple × momentum × endurance × breadth. The multiple is the median market-cap-to-TVL ratio of the category's trading peers, winsorized to [0.02×, 4×] and shrunk toward the global median (0.214×) by peer count, so a category with one peer borrows the market's average and one with many speaks for itself. Momentum reads the seven-day TVL change, endurance the time the protocol has run with no token, breadth the chains it already runs on. No protocol name is special-cased and no value is typed in by hand: the same program would rank a future snapshot the same way. Every row carries a farm plan derived from its own category, chains, TVL tier and seven-day tape, with a cost and a time on every step.

## Screenshots

![Board](screenshots/1-board.png)

The board: every pre-token protocol ranked by implied value, with its TVL, seven-day change, age with no token, peer multiple and radar score. Watchlist rows wear amber; early finds below the floor wear green.

![Protocol detail](screenshots/2-detail.png)

One protocol in full: the valuation broken into its factors, the trading peers that price it, and a note that the page recomputes the row from the raw figures to the same number board.json carries.

![Filtered view](screenshots/3-filtered.png)

The board filtered to one category (RWA). Search, category, chain, tier and seven sort orders are all live, and the view is in the URL hash, so a filtered board is a link.

## Run it

Needs Node.js 22 or newer; there is nothing to install. With the sealed snapshot mounted at /input:

```sh
node main.ts
```

(A snapshot elsewhere works too: `node main.ts --input /path/to/snapshot.json`.) `main.ts` writes `/output/board.json`, the dashboard's `data.js`, the dashboard and screenshots, and `/output/dossier.json`. Open `dashboard/index.html` from the output to read the board; it renders entirely from the data written beside it, with no network.

---

<sub>Entered on [make.fun](https://make.fun/?ref=4p3aqcg9&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
