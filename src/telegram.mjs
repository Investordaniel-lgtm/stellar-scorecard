// Build an alert and send it to a Telegram channel.

export function formatAlert({ name, network, id }, lines) {
  const net = network === "mainnet" ? "public" : "testnet";
  const text = [
    `${name} (${network})`,
    ...lines,
    "",
    "Risk notes are guesses from function names, not proof.",
    `https://stellar.expert/explorer/${net}/contract/${id}`,
  ].join("\n");
  return text.length <= 4096 ? text : `${text.slice(0, 3900)}\n... cut short\nhttps://stellar.expert/explorer/${net}/contract/${id}`;
}

export async function sendTelegram(text, { token, chatId }, fetchFn = fetch) {
  let res;
  try {
    res = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
  } catch {
    // Never show the original error: it can contain the token.
    throw new Error("could not reach Telegram");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`Telegram refused: ${res.status} ${body.description ?? ""}`);
  }
}
