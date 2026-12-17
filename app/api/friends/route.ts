import { NextResponse } from "next/server";
import { sb } from "@/lib/server/admin";
import { handleRouteError, jsonError, readJsonObject } from "@/lib/server/api";
import { requireGoogleSession, type GoogleAccountRow } from "@/lib/server/googleAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRESENCE_WINDOW_MS = 70_000;
const NO_STORE = { "Cache-Control": "no-store" };

interface FriendshipRow {
  id: string;
  user_low: string;
  user_high: string;
  requested_by: string;
  status: "pending" | "accepted";
  channel_key: string;
  created_at: string;
  accepted_at: string | null;
}

interface FriendAccountRow {
  id: string;
  name: string;
  picture: string | null;
  last_seen_at: string | null;
  studying: boolean | null;
}

function pairFor(a: string, b: string): { low: string; high: string } {
  return a < b ? { low: a, high: b } : { low: b, high: a };
}

function presenceOf(row: FriendAccountRow): "studying" | "online" | "offline" {
  const last = row.last_seen_at ? Date.parse(row.last_seen_at) : 0;
  if (!last || Date.now() - last > PRESENCE_WINDOW_MS) return "offline";
  return row.studying ? "studying" : "online";
}

function otherId(row: FriendshipRow, meId: string): string {
  return row.user_low === meId ? row.user_high : row.user_low;
}

async function loadFriendAccounts(ids: string[]): Promise<Map<string, FriendAccountRow>> {
  const unique = Array.from(new Set(ids));
  const map = new Map<string, FriendAccountRow>();
  if (unique.length === 0) return map;
  const rows = await sb<FriendAccountRow[]>(
    `google_accounts?id=in.(${unique.join(",")})&select=id,name,picture,last_seen_at,studying&limit=200`,
  );
  for (const row of rows ?? []) map.set(row.id, row);
  return map;
}

function friendPayload(row: FriendshipRow, meId: string, accounts: Map<string, FriendAccountRow>) {
  const id = otherId(row, meId);
  const account = accounts.get(id);
  return {
    friendshipId: row.id,
    accountId: id,
    name: account?.name?.trim() || "طالب فَهِّمني",
    picture: account?.picture ?? null,
    status: account ? presenceOf(account) : "offline",
    lastSeenAt: account?.last_seen_at ?? null,
    since: row.accepted_at ?? row.created_at,
  };
}

/** قائمة الأصدقاء والطلبات وحالة كل صديق (يدرس / متصل / غير متصل). */
export async function GET(request: Request) {
  try {
    const me = await requireGoogleSession(request);
    const rows =
      (await sb<FriendshipRow[]>(
        `friendships?or=(user_low.eq.${me.id},user_high.eq.${me.id})&select=id,user_low,user_high,requested_by,status,channel_key,created_at,accepted_at&order=created_at.desc&limit=500`,
      )) ?? [];
    const accounts = await loadFriendAccounts(
      rows.filter((row) => row.status === "accepted" || row.status === "pending").map((row) => otherId(row, me.id)),
    );

    const friends = rows
      .filter((row) => row.status === "accepted")
      .map((row) => friendPayload(row, me.id, accounts))
      .sort((a, b) => {
        const rank = { studying: 0, online: 1, offline: 2 } as const;
        return rank[a.status] - rank[b.status] || a.name.localeCompare(b.name, "ar");
      });
    const incoming = rows
      .filter((row) => row.status === "pending" && row.requested_by !== me.id)
      .map((row) => friendPayload(row, me.id, accounts));
    const outgoing = rows
      .filter((row) => row.status === "pending" && row.requested_by === me.id)
      .map((row) => friendPayload(row, me.id, accounts));

    return NextResponse.json(
      {
        ok: true,
        me: { id: me.id, name: me.name, email: me.email, picture: me.picture },
        friends,
        incoming,
        outgoing,
        serverTime: new Date().toISOString(),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return handleRouteError(error, "friends-get");
  }
}

/** إجراءات: نبضة الحضور، طلب صداقة، رد على طلب، إزالة صديق. */
export async function POST(request: Request) {
  try {
    const me: GoogleAccountRow = await requireGoogleSession(request);
    const body = await readJsonObject(request);
    if (!body) return jsonError("طلب غير صالح.", 400, "INVALID_JSON");
    const action = body.action;

    if (action === "heartbeat") {
      const studying = body.studying === true;
      await sb(`google_accounts?id=eq.${me.id}`, {
        method: "PATCH",
        body: { last_seen_at: new Date().toISOString(), studying },
      });
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }

    if (action === "request") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonError("اكتب بريد صديقك على جوجل بشكل صحيح.", 400, "FRIEND_EMAIL_INVALID");
      }
      if (email === me.email.toLowerCase()) {
        return jsonError("ما بتقدر تضيف حالك كصديق 🙂", 400, "FRIEND_SELF");
      }
      const found = await sb<Array<{ id: string }>>(
        `google_accounts?email=eq.${encodeURIComponent(email)}&select=id&limit=1`,
      );
      const target = found?.[0];
      if (!target) {
        return jsonError(
          "ما في حساب على فَهِّمني بهذا البريد. تأكد إنه صديقك سجّل دخول بجوجل أولًا.",
          404,
          "FRIEND_NOT_FOUND",
        );
      }
      const { low, high } = pairFor(me.id, target.id);
      const existing = await sb<FriendshipRow[]>(
        `friendships?user_low=eq.${low}&user_high=eq.${high}&select=id,user_low,user_high,requested_by,status,channel_key,created_at,accepted_at&limit=1`,
      );
      const row = existing?.[0];
      if (row) {
        if (row.status === "accepted") {
          return NextResponse.json({ ok: true, alreadyFriends: true, message: "أنتو أصدقاء بالفعل ✨" }, { headers: NO_STORE });
        }
        if (row.requested_by === me.id) {
          return NextResponse.json({ ok: true, pending: true, message: "الطلب مرسل من قبل — بانتظار موافقة صديقك." }, { headers: NO_STORE });
        }
        // صديقك كان قد أرسل لك طلبًا: نعتبره قبولًا تلقائيًا.
        const accepted = await sb<FriendshipRow[]>(
          `friendships?id=eq.${row.id}&select=id,user_low,user_high,requested_by,status,channel_key,created_at,accepted_at`,
          { method: "PATCH", prefer: "return=representation", body: { status: "accepted", accepted_at: new Date().toISOString() } },
        );
        return NextResponse.json(
          { ok: true, accepted: true, message: "تمت الصداقة! صديقك كان مرسل لك طلبًا 🎉", friendship: accepted?.[0] ?? null },
          { headers: NO_STORE },
        );
      }
      const inserted = await sb<FriendshipRow[]>("friendships", {
        method: "POST",
        prefer: "return=representation",
        body: { user_low: low, user_high: high, requested_by: me.id, status: "pending" },
      });
      return NextResponse.json(
        { ok: true, sent: true, message: "انرسل طلب الصداقة — لما يقبله صديقك رح يبين عندك.", friendship: inserted?.[0] ?? null },
        { headers: NO_STORE },
      );
    }

    if (action === "respond") {
      const id = typeof body.friendshipId === "string" ? body.friendshipId : "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("طلب الصداقة غير صحيح.", 400, "FRIEND_REQUEST_INVALID");
      if (typeof body.accept !== "boolean") return jsonError("اختر قبول أو رفض الطلب.", 400, "FRIEND_RESPONSE_INVALID");
      const rows = await sb<FriendshipRow[]>(
        `friendships?id=eq.${id}&select=id,user_low,user_high,requested_by,status,channel_key,created_at,accepted_at&limit=1`,
      );
      const row = rows?.[0];
      if (!row || (row.user_low !== me.id && row.user_high !== me.id)) {
        return jsonError("طلب الصداقة غير موجود.", 404, "FRIEND_REQUEST_NOT_FOUND");
      }
      if (row.status !== "pending" || row.requested_by === me.id) {
        return jsonError("هذا الطلب ما عاد قابل للرد.", 409, "FRIEND_REQUEST_CLOSED");
      }
      if (!body.accept) {
        await sb(`friendships?id=eq.${id}`, { method: "DELETE" });
        return NextResponse.json({ ok: true, declined: true, message: "تم رفض الطلب." }, { headers: NO_STORE });
      }
      await sb(`friendships?id=eq.${id}`, {
        method: "PATCH",
        body: { status: "accepted", accepted_at: new Date().toISOString() },
      });
      return NextResponse.json({ ok: true, accepted: true, message: "تمت الصداقة 🎉 ابدأ شات مؤقت أو شوف حالة صديقك." }, { headers: NO_STORE });
    }

    if (action === "remove") {
      const id = typeof body.friendshipId === "string" ? body.friendshipId : "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("طلب الصداقة غير صحيح.", 400, "FRIEND_REQUEST_INVALID");
      const rows = await sb<FriendshipRow[]>(
        `friendships?id=eq.${id}&select=id,user_low,user_high,requested_by,status,channel_key,created_at,accepted_at&limit=1`,
      );
      const row = rows?.[0];
      if (!row || (row.user_low !== me.id && row.user_high !== me.id)) {
        return jsonError("طلب الصداقة غير موجود.", 404, "FRIEND_REQUEST_NOT_FOUND");
      }
      await sb(`friendships?id=eq.${id}`, { method: "DELETE" });
      return NextResponse.json(
        { ok: true, removed: true, message: row.status === "accepted" ? "تمت إزالة الصديق." : "تم إلغاء الطلب." },
        { headers: NO_STORE },
      );
    }

    return jsonError("إجراء غير معروف.", 400, "INVALID_ACTION");
  } catch (error) {
    return handleRouteError(error, "friends-post");
  }
}
