import test from "node:test";
import assert from "node:assert/strict";
import { canReplaceCode, findAdmins, keysNeeded, describeController } from "../src/analyze.mjs";

// Smallest possible Wasm that imports one function from module "l".
const wasm = (name) =>
  Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0,
    2, 7, 1, 1, 108, 1, name.charCodeAt(0), 0, 0]);

const account = (med, ...weights) => ({
  thresholds: { med_threshold: med },
  signers: weights.map((weight) => ({ type: "ed25519_public_key", weight })),
});

const G = "G" + "A".repeat(55);

test("detects code replacement imports", async () => {
  assert.equal(await canReplaceCode(wasm("6")), true);
  assert.equal(await canReplaceCode(wasm("j")), true);
  assert.equal(await canReplaceCode(wasm("1")), false);
});

test("finds only address-valued admin entries", () => {
  const found = findAdmins([
    { key: ["Controller"], value: G },
    { key: "Token", value: G },
    { key: "Admin", value: 5 },
  ]);
  assert.equal(found.length, 1);
});

test("counts the keys needed", () => {
  assert.equal(keysNeeded(account(0, 1)), 1);
  assert.equal(keysNeeded(account(2, 1, 1)), 2);
  assert.equal(keysNeeded(account(2, 2, 1)), 1);
  assert.equal(keysNeeded(account(100)), null);
});

test("describes the controller in plain words", () => {
  assert.equal(describeController("C" + "A".repeat(55), null), "another contract");
  assert.equal(describeController(G, account(2, 1, 1)), "2 keys together");
  assert.equal(describeController(G, account(100)), "locked (no usable keys)");
  assert.equal(describeController(G, null), "unknown (account not readable)");
});
