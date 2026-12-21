"use client";

import { useState } from "react";
import { telegramChatIds, testNotification } from "./actions";

export default function NotifySetup() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<{ msg: string }>) {
    setBusy(true);
    setMsg((await fn()).msg);
    setBusy(false);
  }
  return (
    <div className="card">
      <p className="row">
        <button type="button" className="secondary" disabled={busy} onClick={() => run(testNotification)}>Δοκιμαστική ειδοποίηση</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => run(telegramChatIds)}>Βρες το Telegram chat ID μου</button>
      </p>
      {msg && <p className="muted" style={{ wordBreak: "break-all" }}>{msg}</p>}
    </div>
  );
}
