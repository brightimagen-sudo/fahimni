import { NextResponse } from "next/server";
import { sb } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { requireGoogleSession } from "@/lib/server/googleAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatFriendship {
  id: string;
  user_low: string;
  user_high: string;
  status: "pending" | "accepted";
  channel_key: string;
}

/** يعيد إعداد قناة الشات المؤقت (Realtime Broadcast) لصديقين مقبولين فقط. */
export async function GET(request: Request) {
  try {
    const me = await requireGoogleSession(request);
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("المحادثة غير صحيحة.", 400, "CHAT_ID_INVALID");
    const rows = await sb<ChatFriendship[]>(
      `friendships?id=eq.${id}&select=id,user_low,user_high,status,channel_key&limit=1`,
    );
    const row = rows?.[0];
    if (!row || (row.user_low !== me.id && row.user_high !== me.id)) {
      return jsonError("المحادثة غير موجودة.", 404, "CHAT_NOT_FOUND");
    }
    if (row.status !== "accepted") {
      return jsonError("الشات المؤقت متاح للأصدقاء المقبولين فقط.", 403, "CHAT_NOT_FRIENDS");
    }
    // إعداد Realtime يُقرأ من بيئة الخادم فقط (لا نضع عنوان/مفتاح Supabase في الكود المصدري).
    const publicUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const publicKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
    if (!publicUrl || !publicKey) {
      return jsonError("الشات المؤقت غير مضبوط على الخادم بعد.", 503, "CHAT_NOT_CONFIGURED");
    }
    const other = row.user_low === me.id ? row.user_high : row.user_low;
    const accounts = await sb<Array<{ id: string; name: string; picture: string | null }>>(
      `google_accounts?id=eq.${other}&select=id,name,picture&limit=1`,
    );
    const friend = accounts?.[0];
    return NextResponse.json(
      {
        ok: true,
        channel: `friend:${row.channel_key}`,
        url: publicUrl,
        key: publicKey,
        friend: { id: other, name: friend?.name?.trim() || "صديقك", picture: friend?.picture ?? null },
        me: { id: me.id, name: me.name, picture: me.picture },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "friends-chat");
  }
}
