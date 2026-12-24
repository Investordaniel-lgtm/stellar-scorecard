// Pure rules, no network, so they can be tested.

// Host functions (module "l") that let a contract swap its own code.
const UPDATE_IMPORTS = ["6", "j"];

export async function canReplaceCode(wasm) {
  const imports = WebAssembly.Module.imports(await WebAssembly.compile(wasm));
  return imports.some((i) => i.module === "l" && UPDATE_IMPORTS.includes(i.name));
}

// Stored entries whose key suggests control, e.g. Admin, Owner, Controller.
export function findAdmins(entries) {
  return entries.filter(
    ({ key, value }) =>
      /admin|owner|controller/i.test(JSON.stringify(key)) &&
      typeof value === "string" &&
      /^[GC][A-Z2-7]{55}$/.test(value),
  );
}

// Fewest keys that can reach the medium threshold (what contract auth requires).
// Returns null when no combination of keys is enough.
export function keysNeeded(account) {
  const weights = account.signers
    .filter((s) => s.type === "ed25519_public_key" && s.weight > 0)
    .map((s) => s.weight)
    .sort((a, b) => b - a);
  const target = Math.max(account.thresholds.med_threshold, 1);
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    total += weights[i];
    if (total >= target) return i + 1;
  }
  return null;
}

export function describeController(address, account) {
  if (address.startsWith("C")) return "another contract";
  if (!account) return "unknown (account not readable)";
  const n = keysNeeded(account);
  if (n === null) return "locked (no usable keys)";
  return n === 1 ? "ONE key" : `${n} keys together`;
}
