# Pump.fun Paper Sprint: minimal-cost round trips

A bot for the make.fun **Pump.fun Paper Sprint** competition: it paper-trades
pump.fun tokens on a forward replay of recorded Solana chain data and is ranked
on net SOL at the end of a six-hour window.

[![competition](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c.svg)](https://make.fun/competitions/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)
[![rank](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/amber-marten-53/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/rank.svg)](https://make.fun/competitions/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)
[![reward](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/amber-marten-53/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/reward.svg)](https://make.fun/competitions/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)

## What it does

The entry takes the competition's minimum bar and pays as little as possible
for it: 0.011 SOL round trips on 30 liquid coins, bought a few slots after they
appear, sold five slots later (or at market if that sale stalls). It never
holds a large position and never chases a launch.

## Why so little trading

The dev window this entry was built against says the market has no edge left
for a bot that decides two slots late:

- After the replay's two-slot decision latency, the gross forward return of a
  buy is negative at every horizon studied (-2% at 30 slots, -4% at 300, -13%
  at 1000), and a round trip already costs about 2.5% in curve fees plus two
  transaction fees.
- The coins that complete their curve arrive that way in a seven-trade bundle
  with zero duration, so the 14.7x from creation to completion is not reachable
  at normal speed; the launches that reach a high reserve in their first two
  slots then give back most of it.
- The wallets with the best forward returns in one six-hour stretch share no
  names with the best wallets of another: a wallet-copy bot backtests at +0.09
  SOL on the window its list came from and gives the whole edge back on windows
  it did not see.

Holding cash would score exactly zero, but an entry with no round trips misses
the guardrails (a round trip of at least 0.01 SOL on at least 20 coins, drawdown
at most 50%) and ranks below every entry that meets them. Thirty 0.011 SOL
round trips cost about 0.01 SOL in fees and a fraction of a percent each in
price impact, keep the drawdown under 0.2%, and meet the bar with room to
spare. This is a floor, not an edge: the measured result is about -0.01 SOL.

## Run it

```sh
node main.ts        # node 22, no dependencies; speaks the kit's line protocol on stdin/stdout
```

`vendor/agentfun-bot.ts` is the kit's `sdk/ts/makefun-bot.ts`, copied byte for
byte; this entry adds `main.ts` and `strategy.ts`.

Backtested with the kit's own grader on the dev window:

```sh
node cli/makefun.mjs grade-local --kit . --bot <this repository> --driver process
```

## License

MIT, see [LICENSE](LICENSE).
