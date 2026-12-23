// Can a contract replace its own code? Read from the deployed code, not from function names.
import { rpc } from "@stellar/stellar-sdk";

const server = new rpc.Server(process.env.RPC_URL || "https://mainnet.sorobanrpc.com");

const IDS = process.argv.length > 2 ? process.argv.slice(2) : [
  "CCOQM6S7ICIUWA225O5PSJWUBEMXGFSSW2PQFO6FP4DQEKMS5DASRGRR",
  "CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7",
  "CDSYOAVXFY7SM5S64IZPPPYB4GVGGLMQVFREPSQQEZVIWXX5R23G4QSU",
  "CAS3FL6TLZKDGGSISDBWGGPXT3NRR4DYTZD7YOD3HMYO6LTJUVGRVEAM",
  "CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY",
];

// Stellar's host functions that swap a contract's code (module "l" in env.json).
const UPDATE = { 6: "update_current_contract_wasm", j: "update_current_contract_executable_ref" };

for (const id of IDS) {
  try {
    const { executable } = await server.getContractInstance(id);
    let verdict;
    if (executable.type === "contractExecutableStellarAsset") {
      verdict = "BUILT-IN TOKEN: no custom code. Its admin still has token powers.";
    } else if (executable.type !== "contractExecutableWasm") {
      verdict = "REFERENCE: another contract chooses which code runs.";
    } else {
      const wasm = await server.getContractWasmByContractId(id);
      const imports = WebAssembly.Module.imports(await WebAssembly.compile(wasm));
      const found = imports.filter((i) => i.module === "l" && UPDATE[i.name]).map((i) => UPDATE[i.name]);
      verdict = found.length
        ? `CAN replace its code (${found.join(", ")})`
        : "CANNOT replace its own code (no code-update function imported)";
    }
    console.log(`${id.slice(0, 8)}  ${verdict}`);
  } catch (e) {
    console.log(`${id.slice(0, 8)}  FAILED: ${e.message ?? e}`);
  }
}