export async function storage(path: string, body: unknown, method = "POST") {
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "") + "/storage/v1";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const res = await fetch(`${base}/${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`storage ${res.status}`);
  return { base, data: (await res.json()) as any };
}
