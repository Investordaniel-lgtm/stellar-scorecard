// Read-only test: can we tell who controls a Stellar contract? No keys, no money.
import { rpc, contract, scValToNative, Horizon } from "@stellar/stellar-sdk";

const server = new rpc.Server(process.env.RPC_URL || "https://mainnet.sorobanrpc.com");
const horizon = new Horizon.Server("https://horizon.stellar.org");

const IDS = process.argv.length > 2 ? process.argv.slice(2) : [
  "CCOQM6S7ICIUWA225O5PSJWUBEMXGFSSW2PQFO6FP4DQEKMS5DASRGRR", // Blend emitter
  "CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7", // Blend backstop v2
  "CDSYOAVXFY7SM5S64IZPPPYB4GVGGLMQVFREPSQQEZVIWXX5R23G4QSU", // Blend pool factory v2
  "CAS3FL6TLZKDGGSISDBWGGPXT3NRR4DYTZD7YOD3HMYO6LTJUVGRVEAM", // Blend BLND:USDC pool
  "CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY", // BLND token
];

const show = (v) => JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x));

async function signers(address) {
  const a = await horizon.loadAccount(address);
  return {
    signers: a.signers.filter((s) => s.weight > 0).map((s) => `${s.key.slice(0, 6)}… weight ${s.weight}`),
    thresholds: a.thresholds,
  };
}

for (const id of IDS) {
  console.log(`\n=== ${id}`);
  try {
    const instance = await server.getContractInstance(id);
    const type = instance.executable.type;
    console.log("executable:", type);

    for (const entry of instance.storage ?? []) {
      const key = show(scValToNative(entry.key));
      const value = scValToNative(entry.val);
      if (typeof value === "string" && /^[GC][A-Z2-7]{55}$/.test(value)) {
        console.log(`stored address ${key} -> ${value}`);
        if (value.startsWith("G")) console.log("  account control:", show(await signers(value)));
      }
    }

    if (type === "contractExecutableWasm") {
      const spec = contract.Spec.fromWasm(await server.getContractWasmByContractId(id));
      const names = spec.funcs().map((f) => f.name.toString());
      console.log("functions:", names.join(", "));
      const hints = names.filter((n) => /upgrade|wasm|admin|owner/i.test(n));
      console.log("name hints:", hints.length ? hints.join(", ") : "none (this does NOT prove it cannot change)");
    }
  } catch (e) {
    console.log("FAILED:", e.message ?? e);
  }
}