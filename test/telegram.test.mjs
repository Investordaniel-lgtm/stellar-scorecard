import test from "node:test";
import assert from "node:assert/strict";
import { formatAlert, sendTelegram } from "../src/telegram.mjs";

const c = { name: "Demo", network: "testnet", id: "CABC" };
const keys = { token: "SECRET", chatId: "@chan" };

test("builds an alert with a link and a warning", () => {
  const text = formatAlert(c, ["CODE CHANGED"]);
  assert.match(text, /^Demo \(testnet\)\nCODE CHANGED/);
  assert.match(text, /not proof/);
  assert.match(text, /explorer\/testnet\/contract\/CABC$/);
  assert.ok(formatAlert(c, ["x".repeat(9000)]).length <= 4096);
});

test("sends to the channel", async () => {
  let sent;
  await sendTelegram("hi", keys, async (url, options) => {
    sent = JSON.parse(options.body);
    return { ok: true };
  });
  assert.deepEqual([sent.chat_id, sent.text], ["@chan", "hi"]);
});

test("reports failures without leaking the token", async () => {
  const offline = async (url) => { throw new Error(url); };
  await assert.rejects(sendTelegram("hi", keys, offline), (e) => !e.message.includes("SECRET"));
  const refused = async () => ({ ok: false, status: 401, json: async () => ({ description: "Unauthorized" }) });
  await assert.rejects(sendTelegram("hi", keys, refused), /401 Unauthorized/);
});
