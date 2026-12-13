// strategy.ts: capital-preserving round trips for the pump.fun replay
// (agent-fun/replay/v2).
//
// What the dev window showed: after the two-slot decision latency, the gross
// forward return of a buy is negative at every horizon we tested (about -2% at
// 30 slots, -4% at 300, -13% at 1000 for coins with any trading at all), while a
// round trip already costs about 2.5% in curve fees plus two transaction fees.
// Completing coins are launched as instant bundles and cannot be entered at
// normal speed, launches that reach a high reserve in their first slots almost
// always dump right after, and the wallets with the best forward returns in one
// six-hour stretch share no names with the best wallets of the next: copying
// them backtests well on its own window and carries no edge into a new one.
//
// So this entry does not try to beat the market on direction. It takes the
// competition's minimum bar (a round trip of at least 0.01 SOL on at least 20
// coins, maximum drawdown at most 50%) with the smallest round trips it can:
// 0.011 SOL on the first 30 liquid coins, a sell five slots later, and a market
// sell if that sale stalls. Every buy stays under the 1% of real reserve cap and
// the impact is a fraction of a percent, so the run ends a few thousandths of a
// SOL below its start instead of losing SOL on direction. Holding cash outright
// would score better but would miss the bar and rank below every entry that
// meets it.

import type { Batch, Bot, BotState, OrdersResult, Pubkey } from './vendor/agentfun-bot.ts';

const BPS = 10_000n;

export interface Params {
  /** SOL per probe: just over the 0.01 SOL a counted round trip needs. */
  probe: bigint;
  /** Slots to hold before trying to sell. */
  hold: number;
  /** Slots after which a stalled probe is sold at market. */
  hardHold: number;
  /** Slippage accepted by the timed sale. */
  sellSlip: number;
  /** Slippage accepted by the stalled market sale. */
  hardSlip: number;
  /** Only probe coins with at least this much real SOL reserve (low impact). */
  minRqSol: number;
  /** Distinct coins with a filled 0.01+ SOL round trip the entry aims for. */
  target: number;
  /** Probes in flight at once. */
  maxInFlight: number;
}

export const DEFAULT_PARAMS: Params = {
  probe: 11_000_000n,
  hold: 5,
  hardHold: 25,
  sellSlip: 9_500,
  hardSlip: 9_500,
  minRqSol: 4,
  target: 30,
  maxInFlight: 2,
};

type OutOrder =
  | { side: 'buy'; mint: Pubkey; quote_lamports: bigint; max_slippage_bps: number }
  | { side: 'sell'; mint: Pubkey; token_amount: bigint; max_slippage_bps: number };

interface Held {
  slot: number;
  tokens: bigint;
}

export function createStrategy(p: Params = DEFAULT_PARAMS): Bot {
  /** Latest price and real quote reserve per mint, from the tape this batch carried. */
  const book = new Map<Pubkey, { px: number; rq: bigint; slot: number }>();
  const held = new Map<Pubkey, Held>();
  /** Coins with a filled 0.01+ SOL buy (a counted round trip once sold). */
  const counted = new Set<Pubkey>();
  /** Coins with a probe in flight or already filled: never probe twice. */
  const taken = new Set<Pubkey>();

  const onBatch = (state: BotState, batch: Batch): OrdersResult => {
    const slot = batch.slot;
    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        book.set(e.mint, {
          px: pxOf(BigInt(e.virtual_sol_reserves), BigInt(e.virtual_token_reserves)),
          rq: 0n,
          slot: e.slot,
        });
      } else if (e.event === 'TradeEvent') {
        book.set(e.mint, {
          px: pxOf(BigInt(e.virtual_sol_reserves), BigInt(e.virtual_token_reserves)),
          rq: BigInt(e.real_sol_reserves),
          slot: e.slot,
        });
      } else {
        const b = book.get(e.mint);
        if (b !== undefined) b.slot = e.slot;
      }
    }

    for (const f of batch.fills) {
      if (f.side === 'buy') {
        if (f.status !== 'filled') {
          // Rejected or failed: the coin stays untried, no SOL moved.
          taken.delete(f.mint);
          continue;
        }
        const tokens = BigInt(f.token_amount);
        if (tokens > 0n && !held.has(f.mint) && held.size < Number(state.hello.caps.max_open_positions)) {
          held.set(f.mint, { slot, tokens });
        }
        if (BigInt(f.quote_lamports) >= 10_000_000n) counted.add(f.mint);
      } else if (f.status === 'filled') {
        held.delete(f.mint);
      }
    }

    const orders: OutOrder[] = [];
    for (const [mint, h] of held) {
      const age = slot - h.slot;
      if (age >= p.hardHold) orders.push({ side: 'sell', mint, token_amount: h.tokens, max_slippage_bps: p.hardSlip });
      else if (age >= p.hold) orders.push({ side: 'sell', mint, token_amount: h.tokens, max_slippage_bps: p.sellSlip });
    }

    if (taken.size >= p.target) return orders;
    if (orders.length >= Number(state.hello.caps.max_orders_per_batch)) return orders;

    let inFlight = 0;
    for (const m of taken) if (held.has(m)) inFlight++;
    let room = Math.min(p.maxInFlight - inFlight, p.target - taken.size);
    const tx = 105_000n;
    for (const [mint, b] of book) {
      if (room <= 0 || orders.length >= Number(state.hello.caps.max_orders_per_batch)) break;
      if (taken.has(mint) || held.has(mint)) continue;
      if (b.px <= 0 || Number(b.rq) / 1e9 < p.minRqSol) continue;
      if (held.size >= Number(state.hello.caps.max_open_positions)) break;
      const cap = (b.rq * BigInt(state.hello.caps.max_order_bps_of_real_reserve)) / BPS;
      if (p.probe > (cap * 95n) / 100n) continue;
      if (state.freeCashLamports() - p.probe - tx * 2n < 0n) break;
      orders.push({ side: 'buy', mint, quote_lamports: p.probe, max_slippage_bps: 9_500 });
      taken.add(mint);
      room--;
    }
    return orders;
  };
  return { onBatch };
}

function pxOf(vq: bigint, vt: bigint): number {
  return vt === 0n ? 0 : Number(vq) / Number(vt);
}
