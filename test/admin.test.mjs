import test from "node:test";
import assert from "node:assert/strict";
import { adminRoles, readSigners, adminMessages } from "../src/admin.mjs";

const A = "G" + "A".repeat(55);
const B = "G" + "B".repeat(55);
const account = (keys, needed = 0) => ({ signers: keys.map((key) => ({ key, weight: 1 })), needed });
const state = (roles, signers = {}) => ({ roles, signers });

test("finds admin-like entries that hold addresses", () => {
  const roles = adminRoles([
    { key: "Admin", value: A },
    { key: ["EmPauseAdmins"], value: [B, A] },
    { key: ["EmAdminTransferOwnershipDeadline"], value: 0n },
    { key: ["RewardToken"], value: A },
  ]);
  assert.deepEqual(roles, { Admin: [A], EmPauseAdmins: [A, B] });
});

test("reads signers, treating a missing account as null and errors as errors", async () => {
  const reply = (status, body) => async () => ({ status, ok: status === 200, json: async () => body });
  const body = { signers: [{ key: B, weight: 1 }, { key: A, weight: 0 }], thresholds: { med_threshold: 2 } };
  assert.deepEqual(await readSigners("testnet", A, reply(200, body)), account([B], 2));
  assert.equal(await readSigners("testnet", A, reply(404)), null);
  await assert.rejects(readSigners("testnet", A, reply(503)), /503/);
});

test("says nothing on the first look or when nothing changed", () => {
  const now = state({ Admin: [A] }, { [A]: account([A]) });
  assert.deepEqual(adminMessages(undefined, now), []);
  assert.deepEqual(adminMessages({ hash: "old record" }, now), []);
  assert.deepEqual(adminMessages(now, now), []);
});

test("reports a new admin", () => {
  assert.deepEqual(adminMessages(state({ Admin: [A] }), state({ Admin: [B] })), [
    "ADMIN CHANGED: Admin",
    `  was: ${A}`,
    `  now: ${B}`,
  ]);
});

test("reports signer and threshold changes on an admin account", () => {
  const before = state({ Admin: [A] }, { [A]: account([A]) });
  const after = state({ Admin: [A] }, { [A]: account([A, B], 2) });
  assert.deepEqual(adminMessages(before, after), [
    `ADMIN ACCOUNT SIGNERS CHANGED: Admin (${A})`,
    `  signer added: ${B} (weight 1)`,
    "  signature weight needed: 0 -> 2",
  ]);
  assert.match(adminMessages(after, before)[1], /signer removed/);
});
