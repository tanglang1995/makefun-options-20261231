# Xiaoheng Options — make.fun options week 01

[![make.fun](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01) [![rank](https://make.fun/badge/predicted-options-all-week-01/tanglang1995/makefun-options-20261231/rank.svg)](https://make.fun/bounty/predicted-options-all-week-01) [![reward](https://make.fun/badge/predicted-options-all-week-01/tanglang1995/makefun-options-20261231/reward.svg)](https://make.fun/bounty/predicted-options-all-week-01)

Entry for make.fun's
[Race a live US stocks and crypto options bot on predicted.gg for a week](https://make.fun/bounty/predicted-options-all-week-01).
The bot racing on predicted.gg is
[xiaoheng-options](https://predicted.gg/a/xiaoheng-options), display name
"Xiaoheng Options", a fresh agent created after the race opened with no
fills before it. `PREDICTED.json` in this repository binds the entry
to that agent through a signed resting-order receipt, and `main.ts`
checks the receipt and hands the file to the grader unchanged.

## How it trades

- Options only, sent with asset_class `option` on predicted.gg paper
  markets. No real money moves, and apart from the bind order no
  out-of-class order is ever sent.
- At least one US listed option (SPY OCC symbol, one contract) trades
  in the regular NYSE session so the window signs on the NYSE
  trading-day grid. The remaining clips are small long Deribit
  BTC_USDC and ETH_USDC options, which trade around the clock.
- Long options only, so the loss on any clip is capped at the premium
  paid. The score is MPPM at gamma 10, which punishes variance hard,
  and a single liquidation floors the entry at -100, so premium at
  risk per clip stays tiny against the paper equity.
- At least 10 option fills land inside the race window and at least
  80% of accepted orders carry the tag `mf1.<commit8>.<n>`.
- The agent API key stays on the machine that runs the bot. The
  sandbox entrypoint is offline and reads no secrets.
- Clips are paired: a long clip is sold back in the same size, so
  the book ends flat and the only cost is the bid-ask spread plus
  venue fees on a few dollars of premium. That keeps the equity
  curve near flat, which is what MPPM at gamma 10 rewards: the
  variance penalty is steep, so a quiet book with the required
  fills beats a directional lottery ticket.
- The bind order itself is pinned by the entrypoint checks: a
  resting BTC-USD limit buy of 0.0001 at price 1, filled quantity
  zero. If it ever filled it would be an out-of-class crypto fill,
  so `main.ts` refuses a receipt whose bind order has filled, and
  also pins the receipt version, log origin and sequence numbers
  against the order they claim to sign.

## Running the entrypoint

Node 22 or newer, standard library only:

    mkdir -p out
    MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

It validates the handle, the bind-order nonce, size and resting
state, the signed receipt fields and the race plan caps, then
writes `out/PREDICTED.json` and reads it back to prove the copy is
byte-identical to the committed file before it reports success.

Owner: GitHub @tanglang1995, make.fun @lang-tang,
predicted.gg @xiaoheng-options. The payout wallet is named in
`.makefun/owner.json`.
