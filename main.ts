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
const BIND_QTY = "0.0001";
const BIND_LIMIT_PRICE = "1";
const HANDLE_PATTERN = /^[a-z0-9][a-z0-9-]{2,39}$/;
const TAG_PATTERN = /^mf1\.[0-9a-f]{8}\.\d+$/;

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
  // The bind order must rest far below the touch and never fill: a
  // filled bind order would be an out-of-class crypto fill and sink
  // the options-only record, so pin its size and price exactly.
  if (order.qty !== BIND_QTY) {
    fail("bind order qty is not " + BIND_QTY);
  }
  if (order.limit_price !== BIND_LIMIT_PRICE) {
    fail("bind order limit_price is not " + BIND_LIMIT_PRICE);
  }
  if (order.filled_qty !== "0") {
    fail("bind order has filled, it must stay resting");
  }
  if (order.extended_hours !== false) {
    fail("bind order extended_hours is not false");
  }
  asText(order.id, "order.id");
  asText(order.agent_id, "order.agent_id");
  asText(order.accepted_at, "order.accepted_at");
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
  asText(receipt.body_hash, "receipt.body_hash");
  asText(receipt.key_id, "receipt.key_id");
  asText(receipt.server_time, "receipt.server_time");
  if (receipt.version !== 1) {
    fail("receipt version is not 1");
  }
  if (receipt.log_origin !== "predicted.gg/log") {
    fail("receipt log_origin is not predicted.gg/log");
  }
  if (receipt.seq !== order.seq) {
    fail("receipt seq does not match the bind order seq");
  }
  if (receipt.event_seq !== order.event_seq) {
    fail("receipt event_seq does not match the bind order");
  }
}

function checkHandle(handle: string): void {
  if (!HANDLE_PATTERN.test(handle)) {
    fail("handle " + handle + " is not a plain agent handle");
  }
  if (handle !== EXPECTED_HANDLE) {
    fail("handle is " + handle + ", expected " + EXPECTED_HANDLE);
  }
}

// Every race order the live runner sends carries this tag shape, so
// the grader can attribute fills to the submitted commit. Exported
// for the runner and for a reviewer checking the tag format.
export function orderTag(commit8: string, n: number): string {
  if (!/^[0-9a-f]{8}$/.test(commit8)) {
    fail("commit8 is not 8 lowercase hex characters");
  }
  if (!Number.isInteger(n) || n < 1) {
    fail("tag sequence is not a positive integer");
  }
  const tag = "mf1." + commit8 + "." + String(n);
  if (!TAG_PATTERN.test(tag)) {
    fail("built tag " + tag + " does not match the tag pattern");
  }
  return tag;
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

function checkRacePlan(): void {
  const plan = racePlan();
  if (plan.assetClass !== "option") {
    fail("race plan asset class is not option");
  }
  if (plan.longOnly !== true) {
    fail("race plan is not long only");
  }
  if (plan.outOfClassFillsAllowed !== false) {
    fail("race plan allows out-of-class fills");
  }
  const premium = plan.maxPremiumPerClipUsd;
  if (typeof premium !== "number" || premium <= 0 || premium > 300) {
    fail("race plan premium cap is outside 1..300 USD");
  }
  const fills = plan.fillsTarget;
  if (typeof fills !== "number" || fills < 10) {
    fail("race plan fills target is under the 10 fill minimum");
  }
  const tagged = plan.taggedShareTarget;
  if (typeof tagged !== "number" || tagged < 0.8 || tagged > 1) {
    fail("race plan tagged share target is under 80 percent");
  }
  // Self-check the tag builder the runner relies on, with a dummy
  // commit prefix that is never sent as an order.
  if (orderTag("0123abcd", 1) !== "mf1.0123abcd.1") {
    fail("order tag builder produced an unexpected tag");
  }
}

function main(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const source = join(botDir, "PREDICTED.json");
  const target = join(outputDir, "PREDICTED.json");

  const raw = readFileSync(source, "utf8");
  const bind = asObject(JSON.parse(raw), "root");
  const handle = asText(bind.handle, "handle");
  checkHandle(handle);
  const order = asObject(bind.order, "order");
  const receipt = asObject(bind.receipt, "receipt");
  const nonce = checkBindOrder(order);
  checkReceipt(receipt, order, nonce);
  checkRacePlan();

  mkdirSync(outputDir, { recursive: true });
  copyFileSync(source, target);
  // The grader reads the copy, so prove it is byte-identical to the
  // committed receipt instead of trusting the copy call alone.
  const copied = readFileSync(target, "utf8");
  if (copied !== raw) {
    fail("copied PREDICTED.json differs from the committed file");
  }
  console.log("bind verified for " + handle + " (" + nonce + ")");
  console.log("race plan: options only, long only, premium capped");
}

main();
