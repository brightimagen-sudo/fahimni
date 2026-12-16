import { NextResponse } from "next/server";
import { generateKeyCode, requireAdmin, sb } from "@/lib/server/admin";
import { AiError } from "@/lib/server/ai";
import { sendWelcomeReminder, type ReminderKeyRow } from "@/lib/server/reminders";
import { handleRouteError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_DAYS = [1, 10, 30];
const DAY_MS = 86_400_000;

function bad(message: string): never {
  throw new AiError(message, { code: "BAD_REQUEST", status: 400 });
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function keyId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) bad("معرّف غير صالح.");
  return value;
}

function ammanToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Amman" });
}

export async function GET(request: Request) {
  try {
    requireAdmin(request);
    const today = ammanToday();
    const keys = await sb<unknown[]>(
      `access_keys?select=*,key_devices(device_id,first_seen,last_seen),key_usage(day,ai_calls)&key_usage.day=eq.${today}&order=created_at.desc`,
    );
    return NextResponse.json({ keys: keys ?? [], today }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "admin-list");
  }
}

export async function POST(request: Request) {
  try {
    requireAdmin(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = text(body.action, 30);

    if (action === "create") {
      const name = text(body.name, 80);
      if (!name) bad("اكتب اسم الطالب.");
      const days = Number(body.days);
      if (!ALLOWED_DAYS.includes(days)) bad("مدة غير مسموحة.");
      const maxDevices = body.max_devices === undefined ? 3 : Number(body.max_devices);
      if (!Number.isInteger(maxDevices) || maxDevices < 1 || maxDevices > 10) bad("عدد الأجهزة بين 1 و10.");
      const expiresAt = new Date(Date.now() + days * DAY_MS).toISOString();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          const rows = await sb<Record<string, unknown>[]>("access_keys", {
            method: "POST",
            prefer: "return=representation",
            body: {
              code: generateKeyCode(),
              student_name: name,
              phone: text(body.phone, 30) || null,
              note: text(body.note, 200) || null,
              expires_at: expiresAt,
              max_devices: maxDevices,
            },
          });
          const created = (rows?.[0] ?? null) as unknown as ReminderKeyRow | null;
          let welcome: { sent: boolean; error?: string } | null = null;
          if (created) {
            // رسالة ترحيب تلقائية إن كان واتساب مضبوطًا؛ فشلها لا يُفشل إنشاء المفتاح.
            try {
              welcome = await sendWelcomeReminder(created, days);
            } catch {
              welcome = { sent: false, error: "welcome-failed" };
            }
          }
          return NextResponse.json({ ok: true, key: created, days, max_devices: maxDevices, welcome });
        } catch (error) {
          if (!(error instanceof AiError && error.code === "DB_CONFLICT")) throw error;
        }
      }
      bad("تعذّر توليد مفتاح فريد. أعد المحاولة.");
    }

    if (action === "renew") {
      const id = keyId(body.id);
      const days = Number(body.days);
      if (!ALLOWED_DAYS.includes(days)) bad("مدة غير مسموحة.");
      const rows = await sb<{ expires_at: string }[]>(`access_keys?id=eq.${id}&select=expires_at`);
      if (!rows?.length) bad("المفتاح غير موجود.");
      const base = Math.max(Date.now(), new Date(rows[0].expires_at).getTime());
      await sb(`access_keys?id=eq.${id}`, {
        method: "PATCH",
        body: { expires_at: new Date(base + days * DAY_MS).toISOString(), is_active: true },
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "toggle") {
      const id = keyId(body.id);
      await sb(`access_keys?id=eq.${id}`, { method: "PATCH", body: { is_active: Boolean(body.active) } });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_devices") {
      const id = keyId(body.id);
      await sb(`key_devices?key_id=eq.${id}`, { method: "DELETE" });
      return NextResponse.json({ ok: true });
    }

    if (action === "delete") {
      const id = keyId(body.id);
      await sb(`access_keys?id=eq.${id}`, { method: "DELETE" });
      return NextResponse.json({ ok: true });
    }

    if (action === "update") {
      const id = keyId(body.id);
      const patch: Record<string, unknown> = {};
      if ("name" in body) {
        const name = text(body.name, 80);
        if (!name) bad("الاسم لا يمكن أن يكون فارغًا.");
        patch.student_name = name;
      }
      if ("phone" in body) patch.phone = text(body.phone, 30) || null;
      if ("note" in body) patch.note = text(body.note, 200) || null;
      if ("max_devices" in body) {
        const value = Number(body.max_devices);
        if (!Number.isInteger(value) || value < 1 || value > 10) bad("عدد الأجهزة بين 1 و10.");
        patch.max_devices = value;
      }
      if ("daily_ai_limit" in body) {
        const value = Number(body.daily_ai_limit);
        if (!Number.isInteger(value) || value < 10 || value > 1_000_000) bad("الحد اليومي بين 10 و100000، أو 1000000 لـ «بلا حد».");
        patch.daily_ai_limit = value;
      }
      if (!Object.keys(patch).length) bad("لا يوجد ما يُحدَّث.");
      await sb(`access_keys?id=eq.${id}`, { method: "PATCH", body: patch });
      return NextResponse.json({ ok: true });
    }

    bad("إجراء غير معروف.");
  } catch (error) {
    return handleRouteError(error, "admin-action");
  }
}
