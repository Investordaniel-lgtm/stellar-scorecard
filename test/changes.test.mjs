import test from "node:test";
import assert from "node:assert/strict";
import { riskOf, pendingUpgrade, countdown, messages } from "../src/changes.mjs";

const state = (hash, functions, pending = null) => ({ hash, functions, pending });

test("flags risky function names only", () => {
  assert.equal(riskOf("set_paused"), "may pause or stop the contract");
  assert.equal(riskOf("clawback"), "may move or take back funds");
  assert.equal(riskOf("deposit"), null);
});

test("reads an announced upgrade, and ignores a zero deadline", () => {
  const entries = (deadline) => [
    { key: ["UpgradeDeadline"], value: deadline },
    { key: ["FutureWASM"], value: Uint8Array.from([171, 205]) },
  ];
  assert.deepEqual(pendingUpgrade(entries(1000n)), { deadline: 1000, wasmHash: "abcd" });
  assert.equal(pendingUpgrade(entries(0n)), null);
  assert.equal(pendingUpgrade([]), null);
});

test("writes a countdown", () => {
  assert.equal(countdown(90060, 0), "1d 1h 1m left");
  assert.match(countdown(5, 10), /can be applied now/);
});

test("reports code changes, announcements and cancellations", () => {
  assert.deepEqual(messages(undefined, state("a", ["x"]), 0), []);
  assert.deepEqual(messages(state("a", ["x"]), state("a", ["x"]), 0), []);
  assert.deepEqual(messages(state("a", ["x"]), state("b", ["x", "pause"]), 0), [
    "CODE CHANGED",
    "  added: pause (may pause or stop the contract)",
  ]);
  const pending = { deadline: 3600, wasmHash: "ff" };
  assert.match(messages(state("a", []), state("a", [], pending), 0)[0], /^UPGRADE ANNOUNCED/);
  assert.deepEqual(messages(state("a", [], pending), state("a", [], pending), 0), []);
  assert.deepEqual(messages(state("a", [], pending), state("a", []), 0), ["ANNOUNCED UPGRADE CANCELLED"]);
});
