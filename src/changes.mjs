// What changed in a contract? Pure rules, so they can be tested.

// A hint from the function name only. It is not proof of what the code does.
const RISKS = [
  [/pause|freeze|halt|emergency|kill|shutdown/i, "may pause or stop the contract"],
  [/clawback|sweep|rescue|drain|seize/i, "may move or take back funds"],
  [/upgrade|admin|owner|role/i, "may change who is in control"],
  [/fee/i, "may change fees"],
];
export const riskOf = (name) => RISKS.find(([re]) => re.test(name))?.[1] ?? null;

export const diffFunctions = (before, after) => ({
  added: after.filter((f) => !before.includes(f)),
  removed: before.filter((f) => !after.includes(f)),
});

const toHex = (v) => (v instanceof Uint8Array ? Buffer.from(v).toString("hex") : null);

// Aquarius-style notice: UpgradeDeadline (unix seconds, 0 = none) and FutureWASM.
export function pendingUpgrade(entries) {
  const get = (name) => entries.find((e) => [e.key].flat().join(".") === name)?.value;
  const deadline = Number(get("UpgradeDeadline") ?? 0);
  if (!deadline) return null;
  return { deadline, wasmHash: toHex(get("FutureWASM")) };
}

export function countdown(deadline, nowSeconds) {
  const left = deadline - nowSeconds;
  if (left <= 0) return "the waiting period is over, it can be applied now";
  const hours = Math.floor(left / 3600);
  return `${Math.floor(hours / 24)}d ${hours % 24}h ${Math.floor((left % 3600) / 60)}m left`;
}

// Compare what we saw last time with what is there now.
export function messages(before, after, nowSeconds) {
  const out = [];
  if (before && before.hash !== after.hash) {
    const { added, removed } = diffFunctions(before.functions, after.functions);
    out.push("CODE CHANGED");
    for (const f of added) out.push(`  added: ${f}${riskOf(f) ? ` (${riskOf(f)})` : ""}`);
    for (const f of removed) out.push(`  removed: ${f}`);
    if (!added.length && !removed.length) out.push("  same function names, but the code inside is different");
  }
  const a = after.pending;
  const b = before?.pending;
  if (a && (a.deadline !== b?.deadline || a.wasmHash !== b?.wasmHash)) {
    out.push(`UPGRADE ANNOUNCED: ${countdown(a.deadline, nowSeconds)}`);
  }
  if (b && !a && before.hash === after.hash) out.push("ANNOUNCED UPGRADE CANCELLED");
  return out;
}
