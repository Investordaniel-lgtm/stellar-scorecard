// Who is in control of a contract, and did that change?
const ADDRESS = /^[GC][A-Z2-7]{55}$/;
const HORIZON = {
  mainnet: "https://horizon.stellar.org",
  testnet: "https://horizon-testnet.stellar.org",
};

// Admin-like entries in the contract's instance storage, for example "Admin" or "PauseAdmin".
export function adminRoles(entries) {
  const roles = {};
  for (const e of entries) {
    const name = [e.key].flat().join(".");
    if (!/admin|operator|owner/i.test(name)) continue;
    const addresses = [e.value].flat().filter((v) => typeof v === "string" && ADDRESS.test(v));
    if (addresses.length) roles[name] = addresses.sort();
  }
  return roles;
}

// The keys that can sign for an admin account. "needed" is the medium threshold.
export async function readSigners(network, address, fetchFn = fetch) {
  const res = await fetchFn(`${HORIZON[network]}/accounts/${address}`);
  if (res.status === 404) return null; // the account does not exist
  if (!res.ok) throw new Error(`Horizon answered ${res.status}`);
  const { signers, thresholds } = await res.json();
  return {
    signers: signers
      .filter((s) => s.weight > 0)
      .map((s) => ({ key: s.key, weight: s.weight }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    needed: thresholds.med_threshold,
  };
}

const list = (addresses) => addresses?.join(", ") ?? "(nobody)";

function signerChanges(before, after) {
  if (!before || !after) {
    if (before === after) return [];
    return [after ? "  the account was created" : "  the account no longer exists"];
  }
  const old = new Map(before.signers.map((s) => [s.key, s.weight]));
  const now = new Map(after.signers.map((s) => [s.key, s.weight]));
  const out = [];
  for (const [key, weight] of now) {
    if (!old.has(key)) out.push(`  signer added: ${key} (weight ${weight})`);
    else if (old.get(key) !== weight) out.push(`  signer weight: ${key} ${old.get(key)} -> ${weight}`);
  }
  for (const key of old.keys()) if (!now.has(key)) out.push(`  signer removed: ${key}`);
  if (before.needed !== after.needed) out.push(`  signature weight needed: ${before.needed} -> ${after.needed}`);
  return out;
}

export function adminMessages(before, after) {
  const out = [];
  if (!before?.roles) return out; // nothing recorded yet, so nothing to compare
  for (const role of new Set([...Object.keys(before.roles), ...Object.keys(after.roles)])) {
    const was = list(before.roles[role]);
    const now = list(after.roles[role]);
    if (was !== now) out.push(`ADMIN CHANGED: ${role}`, `  was: ${was}`, `  now: ${now}`);
  }
  for (const [address, account] of Object.entries(after.signers)) {
    if (!(address in before.signers)) continue;
    const changes = signerChanges(before.signers[address], account);
    if (!changes.length) continue;
    const roles = Object.keys(after.roles).filter((r) => after.roles[r].includes(address));
    out.push(`ADMIN ACCOUNT SIGNERS CHANGED: ${roles.join(", ")} (${address})`, ...changes);
  }
  return out;
}
