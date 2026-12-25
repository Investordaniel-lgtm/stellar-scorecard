// Watch contracts and say what changed since the last run. Read-only.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { rpc, contract, scValToNative } from "@stellar/stellar-sdk";
import { messages, pendingUpgrade } from "./src/changes.mjs";
import { formatAlert, sendTelegram } from "./src/telegram.mjs";
import { adminRoles, readSigners, adminMessages } from "./src/admin.mjs";

const RPC = {
  mainnet: "https://mainnet.sorobanrpc.com",
  testnet: "https://soroban-testnet.stellar.org",
};

async function look({ network, id }) {
  const server = new rpc.Server(RPC[network]);
  const wasm = await server.getContractWasmByContractId(id);
  const instance = await server.getContractInstance(id);
  const entries = (instance.storage ?? []).map((e) => ({
    key: scValToNative(e.key),
    value: scValToNative(e.val),
  }));
  const roles = adminRoles(entries);
  const signers = {};
  for (const address of [...new Set(Object.values(roles).flat())].sort()) {
    if (address.startsWith("G")) signers[address] = await readSigners(network, address);
  }
  return {
    hash: createHash("sha256").update(wasm).digest("hex"),
    functions: contract.Spec.fromWasm(wasm).funcs().map((f) => f.name.toString()).sort(),
    pending: pendingUpgrade(entries),
    roles,
    signers,
  };
}

const telegram = { token: process.env.TELEGRAM_BOT_TOKEN, chatId: process.env.TELEGRAM_CHAT_ID };
const enabled = Boolean(telegram.token && telegram.chatId);
console.log(`Telegram alerts: ${enabled ? "on" : "off"}`);

if (process.env.GITHUB_ACTIONS && !enabled) throw new Error("Telegram secrets missing: add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID");

if (process.argv.includes("--test")) {
  if (!enabled) throw new Error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env");
  await sendTelegram("Test message from the contract watcher.", telegram);
  console.log("Test message sent");
  process.exit(0);
}

const STATE = process.env.STATE_FILE ?? "state.json";
const list = JSON.parse(await readFile("watchlist.json", "utf8"));
const state = await readFile(STATE, "utf8").then(JSON.parse).catch(() => ({}));

for (const c of list) {
  try {
    const before = state[c.id];
    const after = await look(c);
    const news = [...messages(before, after, Math.floor(Date.now() / 1000)), ...adminMessages(before, after)];
    const head = before ? (news.length ? "" : "no change") : `first look, ${after.functions.length} functions`;
    console.log(`${c.name}: ${head}`);
    if (!before?.roles) console.log(`  now tracking ${Object.keys(after.roles).length} admin roles`);
    for (const line of news) console.log(`  ${line}`);
    // Remember the new state only after the alert went out, so a failure retries.
    if (news.length && enabled) await sendTelegram(formatAlert(c, news), telegram);
    state[c.id] = after;
  } catch (e) {
    process.exitCode = 1;
    console.log(`${c.name}: FAILED: ${e.message ?? e}`);
  }
}
await writeFile(STATE, JSON.stringify(state, null, 2));
