export interface SlotKey {
  channel: string;
  date: string;
  slot: number;
}

export interface LedgerRow extends SlotKey {
  n: number;
  status: "DONE" | "FAILED";
  youtubeId?: string;
}

export interface LedgerDecision {
  action: "upload" | "skip";
  reason: string;
}

export function decide(n: number, row: LedgerRow | undefined): LedgerDecision {
  if (!row) return { action: "upload", reason: "no ledger row for this slot" };
  if (row.n !== n) throw new Error(`ledger post mismatch: slot has #${row.n}, computed #${n}`);
  if (row.status === "DONE") {
    return { action: "skip", reason: `already posted (${row.youtubeId ?? "no youtube_id"})` };
  }
  return { action: "upload", reason: `previous attempt ${row.status}; retry` };
}

export const ledgerEnabled = (env = process.env): boolean =>
  Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

export async function ledgerStatus(keys: SlotKey[], env = process.env): Promise<LedgerRow[]> {
  if (!keys.length) return [];
  const url = env.SUPABASE_URL?.replace(/\/$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const or = keys.map((k) => `and(channel.eq.${k.channel},date.eq.${k.date},slot.eq.${k.slot})`).join(",");
  const res = await fetch(`${url}/rest/v1/channel_posts?select=channel,date,slot,post_n,status,youtube_id&or=(${or})`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Accept-Profile": "videobot" },
  });
  if (!res.ok) throw new Error(`ledger HTTP ${res.status}: ${await res.text()}`);
  const rows = (await res.json()) as {
    channel: string;
    date: string;
    slot: number;
    post_n: number;
    status: "DONE" | "FAILED";
    youtube_id: string | null;
  }[];
  return rows.map((r) => ({
    channel: r.channel,
    date: r.date,
    slot: r.slot,
    n: r.post_n,
    status: r.status,
    ...(r.youtube_id ? { youtubeId: r.youtube_id } : {}),
  }));
}
