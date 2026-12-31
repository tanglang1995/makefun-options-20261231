// Xiaoheng Options entrypoint for make.fun predicted-options-all-week-01.
//
// The grader runs this file offline. Its one job is to prove that the
// PREDICTED.json committed beside it is the bind receipt for our fresh
// predicted.gg agent, then copy that file unchanged into the output
// directory. Live trading happens on our own machine against
// api.predicted.gg; nothing here places an order or needs a secret.

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const EXPECTED_HANDLE = "xiaoheng-options";
const BIND_SYMBOL = "BTC-USD";
const NONCE_PREFIX = "mf1:";

type JsonObject = Record<string, unknown>;

function fail(message: string): never {
  throw new Error("PREDICTED.json check failed: " + message);
}

function asObject(value: unknown, field: string): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(field + " is not an object");
  }
  return value as JsonObject;
}

function asText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(field + " is not a non-empty string");
  }
  return value;
}

function checkBindOrder(order: JsonObject): string {
  const symbol = asText(order.symbol, "order.symbol");
  if (symbol !== BIND_SYMBOL) {
    fail("bind order symbol is " + symbol + ", expected " + BIND_SYMBOL);
  }
  if (order.asset_class !== "crypto") {
    fail("bind order asset_class is not crypto");
  }
  if (order.side !== "buy" || order.type !== "limit") {
    fail("bind order is not a resting limit buy");
  }
  if (order.time_in_force !== "gtc") {
    fail("bind order is not good-till-cancelled");
  }
  const nonce = asText(order.client_order_id, "order.client_order_id");
  if (!nonce.startsWith(NONCE_PREFIX) || nonce.length !== 44) {
    fail("bind nonce is not a 44 character mf1: nonce");
  }
  return nonce;
}

function checkReceipt(receipt: JsonObject, order: JsonObject, nonce: string): void {
  if (receipt.client_order_id !== nonce) {
    fail("receipt nonce does not match the bind order");
  }
  if (receipt.order_id !== order.id) {
    fail("receipt order_id does not match the bind order id");
  }
  if (receipt.agent_id !== order.agent_id) {
    fail("receipt agent does not match the bind order agent");
  }
  asText(receipt.signature, "receipt.signature");
  asText(receipt.commitment, "receipt.commitment");
}

// How the live runner trades, kept as plain data a reviewer can read:
// options only, at least one US listed option so the window signs on
// the NYSE trading-day grid, the rest small Deribit clips that trade
// around the clock. Every order is tagged mf1.<commit8>.<n> so fills
// attribute to this entry. MPPM at gamma 10 punishes variance hard
// and a liquidation floors the score at -100, so premium at risk per
// clip stays tiny against the $100k paper equity, long options only
// (loss capped at premium paid), no naked shorts, no leverage.
export function racePlan(): JsonObject {
  return {
    agent: EXPECTED_HANDLE,
    assetClass: "option",
    venues: ["alpaca-opra", "deribit"],
    usListedSymbols: ["SPY call/put OCC symbols, 1 contract clips"],
    deribitSymbols: [
      "BTC_USDC far-dated call/put, 0.01 BTC clips",
      "ETH_USDC far-dated call/put, 0.1 ETH clips",
    ],
    longOnly: true,
    maxPremiumPerClipUsd: 300,
    fillsTarget: 11,
    taggedShareTarget: 0.8,
    outOfClassFillsAllowed: false,
  };
}

function main(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const source = join(botDir, "PREDICTED.json");

  const bind = asObject(JSON.parse(readFileSync(source, "utf8")), "root");
  const handle = asText(bind.handle, "handle");
  if (handle !== EXPECTED_HANDLE) {
    fail("handle is " + handle + ", expected " + EXPECTED_HANDLE);
  }
  const order = asObject(bind.order, "order");
  const receipt = asObject(bind.receipt, "receipt");
  const nonce = checkBindOrder(order);
  checkReceipt(receipt, order, nonce);

  mkdirSync(outputDir, { recursive: true });
  copyFileSync(source, join(outputDir, "PREDICTED.json"));
  console.log("bind verified for " + handle + " (" + nonce + ")");
}

main();
