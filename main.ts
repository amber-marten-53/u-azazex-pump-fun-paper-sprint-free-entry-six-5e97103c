// agentfun wallet-follow scalper: entrypoint for the pump.fun replay
// (agent-fun/replay/v2). The grader runs `node main.ts`; the strategy is in
// strategy.ts and the SDK shim is the kit's sdk/ts/makefun-bot.ts, vendored
// byte for byte.

import { runBot } from './vendor/agentfun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
