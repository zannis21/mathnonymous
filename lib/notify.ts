// Sends you a notification. Each channel is optional and turns on when its settings exist in Vercel:
//   Phone push (ntfy app): NTFY_TOPIC
//   Telegram: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID
//   Email (Resend): RESEND_API_KEY + NOTIFY_EMAIL (+ optional NOTIFY_FROM)
// A failed notification never breaks the student's action.
export async function notifyTeacher(text: string): Promise<{ sent: string[]; failed: string[] }> {
  const jobs: { name: string; run: Promise<Response> }[] = [];

  const ntfyTopic = process.env.NTFY_TOPIC;
  if (ntfyTopic) {
    jobs.push({
      name: "ntfy",
      run: fetch(`https://ntfy.sh/${encodeURIComponent(ntfyTopic)}`, {
        method: "POST",
        headers: { Title: "Mathnonymous", "content-type": "text/plain; charset=utf-8" },
        body: text,
      }),
    });
  }

  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChat = process.env.TELEGRAM_CHAT_ID?.trim();
  if (tgToken && tgChat) {
    jobs.push({
      name: "Telegram",
      run: fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: tgChat, text }),
      }),
    });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL;
  if (resendKey && to) {
    jobs.push({
      name: "Email",
      run: fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: process.env.NOTIFY_FROM || "Mathnonymous <onboarding@resend.dev>",
          to: [to],
          subject: text.split("\n")[0],
          text,
        }),
      }),
    });
  }

  const results = await Promise.allSettled(jobs.map((j) => j.run));
  const sent: string[] = [];
  const failed: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled" && r.value.ok) sent.push(jobs[i].name);
    else {
      failed.push(jobs[i].name);
      console.error(`notify ${jobs[i].name} failed`, r.status === "fulfilled" ? r.value.status : r.reason);
    }
  });
  return { sent, failed };
}

/** Finds the chat id of whoever last messaged your Telegram bot (setup helper). */
export async function findTelegramChats(): Promise<{ id: number; name: string }[] | { error: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return [];
  const me = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  if (!me.ok) return { error: "Το TELEGRAM_BOT_TOKEN δεν είναι έγκυρο. Αντέγραψέ το ξανά ολόκληρο από τον BotFather." };
  const bot = ((await me.json()) as { result?: { username?: string } }).result?.username;
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
  if (!res.ok) return { error: `Το Telegram απάντησε με σφάλμα ${res.status}.` };
  const list = await parseChats(res);
  if (!list.length) return { error: `Το token είναι σωστό, για το bot @${bot}. Άνοιξε ΑΥΤΟ το bot στο Telegram, πάτα Start, στείλε «γεια» και ξαναπάτα.` };
  return list;
}

async function parseChats(res: Response): Promise<{ id: number; name: string }[]> {
  const body = (await res.json()) as {
    result?: { message?: { chat?: { id: number; first_name?: string; username?: string } } }[];
  };
  const chats = new Map<number, string>();
  for (const u of body.result ?? []) {
    const c = u.message?.chat;
    if (c) chats.set(c.id, c.first_name ?? c.username ?? String(c.id));
  }
  return [...chats].map(([id, name]) => ({ id, name }));
}
