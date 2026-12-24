// Who can change these contracts? Read-only. Writes results.json as evidence.
import { writeFile, readFile } from "node:fs/promises";
import { rpc, scValToNative, Horizon } from "@stellar/stellar-sdk";
import { canReplaceCode, findAdmins, describeController } from "./src/analyze.mjs";

const NETWORKS = {
  mainnet: { rpc: "https://mainnet.sorobanrpc.com", horizon: "https://horizon.stellar.org" },
  testnet: { rpc: "https://soroban-testnet.stellar.org", horizon: "https://horizon-testnet.stellar.org" },
};

async function codeStatus(server, id, executable) {
  if (executable.type === "contractExecutableStellarAsset") return "built-in token";
  if (executable.type !== "contractExecutableWasm") return "chosen by another contract";
  const wasm = await server.getContractWasmByContractId(id);
  return (await canReplaceCode(wasm)) ? "CAN be replaced" : "cannot be replaced";
}

async function analyze({ name, network, id }) {
  const server = new rpc.Server(NETWORKS[network].rpc);
  const horizon = new Horizon.Server(NETWORKS[network].horizon);
  const instance = await server.getContractInstance(id);
  const entries = (instance.storage ?? []).map((e) => ({
    key: scValToNative(e.key),
    value: scValToNative(e.val),
  }));

  const admins = [];
  for (const { key, value } of findAdmins(entries)) {
    const account = value.startsWith("G")
      ? await horizon.loadAccount(value).catch(() => null)
      : null;
    admins.push({ role: [key].flat().join("."), address: value, control: describeController(value, account) });
  }

  const { sequence } = await server.getLatestLedger();
  return {
    name, network, id,
    code: await codeStatus(server, id, instance.executable),
    admins,
    checkedAtLedger: sequence,
    checkedAt: new Date().toISOString(),
  };
}

const contracts = JSON.parse(await readFile("contracts.json", "utf8"));
const results = [];
for (const c of contracts) {
  try {
    const r = await analyze(c);
    results.push(r);
    const who = r.admins.map((a) => `${a.role}: ${a.control}`).join("; ") || "no stored admin found";
    console.log(`${c.network.padEnd(8)} ${c.name.padEnd(22)} code ${r.code.padEnd(18)} | ${who}`);
  } catch (e) {
    results.push({ ...c, error: e.message ?? String(e) });
    console.log(`${c.network.padEnd(8)} ${c.name.padEnd(22)} FAILED: ${e.message ?? e}`);
  }
}
await writeFile("results.json", JSON.stringify(results, null, 2));
