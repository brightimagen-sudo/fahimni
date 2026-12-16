"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { BooksAdmin } from "@/components/BooksAdmin";
import { HealthAdmin } from "@/components/admin/HealthAdmin";
import { RemindersAdmin } from "@/components/admin/RemindersAdmin";
import { ShelfAdmin } from "@/components/admin/ShelfAdmin";
import { buttonStyles, inputStyles } from "@/lib/ui";

interface DeviceRow {
  device_id: string;
  first_seen: string;
  last_seen: string;
}

interface KeyRow {
  id: string;
  code: string;
  student_name: string;
  phone: string | null;
  note: string | null;
  expires_at: string;
  max_devices: number;
  daily_ai_limit: number;
  is_active: boolean;
  created_at: string;
  key_devices?: DeviceRow[];
  key_usage?: { day: string; ai_calls: number }[];
}

type Status = "active" | "soon" | "expired" | "disabled";
type Filter = "all" | Status;

const DURATIONS = [
  { days: 1, label: "يوم واحد" },
  { days: 10, label: "10 أيام" },
  { days: 30, label: "30 يومًا" },
];

const STATUS_LABEL: Record<Status, string> = {
  active: "فعّال",
  soon: "ينتهي قريبًا",
  expired: "منتهي",
  disabled: "موقوف",
};

const STATUS_STYLE: Record<Status, string> = {
  active: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600",
  soon: "border-amber-500/40 bg-amber-500/10 text-amber-600",
  expired: "border-rose-400/30 bg-rose-500/10 text-rose-500",
  disabled: "border-white/20 bg-white/[0.05] text-slate-400",
};

function daysLeftOf(key: KeyRow): number {
  return Math.max(0, Math.ceil((new Date(key.expires_at).getTime() - Date.now()) / 86_400_000));
}

function statusOf(key: KeyRow): Status {
  if (!key.is_active) return "disabled";
  if (new Date(key.expires_at).getTime() <= Date.now()) return "expired";
  return daysLeftOf(key) <= 3 ? "soon" : "active";
}

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleString("ar-JO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Amman",
    });
  } catch {
    return value;
  }
}

function waNumber(phone?: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("962")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `962${digits.slice(1)}`;
  return digits;
}

function whatsappLink(key: KeyRow): string {
  const left = daysLeftOf(key);
  const message = [
    `مرحبًا ${key.student_name} 👋`,
    "مفتاح دخولك لموقع فَهِّمني:",
    key.code,
    `مدة الاشتراك المتبقية: ${left} يوم`,
    `رابط الموقع: ${typeof window !== "undefined" ? window.location.origin : ""}`,
    key.max_devices === 1
      ? "ملاحظة: المفتاح يعمل على جهاز واحد فقط، فلا تشاركه مع أحد."
      : `ملاحظة: المفتاح يعمل على ${key.max_devices} أجهزة كحد أقصى، فلا تشاركه مع أحد.`,
  ].join("\n");
  const number = waNumber(key.phone);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

async function call(method: "GET" | "POST", body?: unknown): Promise<{ status: number; data: any }> {
  const response = await fetch("/api/admin/keys", {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: any = {};
  try {
    data = await response.json();
  } catch {
    /* ignore */
  }
  return { status: response.status, data };
}

export default function AdminPage() {
  const [phase, setPhase] = useState<"loading" | "login" | "ready">("loading");
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [days, setDays] = useState(30);
  const [maxDevices, setMaxDevices] = useState(3);
  const [created, setCreated] = useState<KeyRow | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [copied, setCopied] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const [tab, setTab] = useState<"keys" | "books" | "shelf" | "health" | "reminders">("keys");

  const exportCsv = () => {
    const cell = (v: unknown) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [["الطالب", "الهاتف", "المفتاح", "ينتهي", "الحالة"], ...visible.map((k) => [k.student_name, k.phone, k.code, formatDate(k.expires_at), STATUS_LABEL[statusOf(k)]])];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    link.download = "fahimni-students.csv";
    link.click();
  };

  const load = useCallback(async () => {
    setError(null);
    const { status, data } = await call("GET");
    if (status === 401) {
      setPhase("login");
      return;
    }
    if (status >= 400) {
      setError(data.error ?? "تعذّر تحميل البيانات.");
      setPhase(status === 503 ? "login" : "ready");
      return;
    }
    setKeys(data.keys ?? []);
    setPhase("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const login = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "تعذّر تسجيل الدخول.");
        return;
      }
      setPassword("");
      setPhase("loading");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setKeys([]);
    setPhase("login");
  };

  const run = async (id: string, body: Record<string, unknown>) => {
    setWorking(id);
    setError(null);
    const { status, data } = await call("POST", body);
    setWorking(null);
    if (status === 401) {
      setPhase("login");
      return false;
    }
    if (status >= 400) {
      setError(data.error ?? "فشلت العملية.");
      return false;
    }
    await load();
    return true;
  };

  const createKey = async () => {
    if (!name.trim()) {
      setError("اكتب اسم الطالب.");
      return;
    }
    setBusy(true);
    setError(null);
    const { status, data } = await call("POST", { action: "create", name, phone, note, days, max_devices: maxDevices });
    setBusy(false);
    if (status === 401) {
      setPhase("login");
      return;
    }
    if (status >= 400) {
      setError(data.error ?? "تعذّر إنشاء المفتاح.");
      return;
    }
    setCreated(data.key as KeyRow);
    setName("");
    setPhone("");
    setNote("");
    await load();
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied((current) => (current === code ? null : current)), 1800);
    } catch {
      setError("تعذّر النسخ. انسخ المفتاح يدويًا.");
    }
  };

  const stats = useMemo(() => {
    const counts = { total: keys.length, active: 0, soon: 0, expired: 0, disabled: 0 };
    for (const key of keys) counts[statusOf(key)] += 1;
    return counts;
  }, [keys]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return keys.filter((key) => {
      if (filter !== "all" && statusOf(key) !== filter) return false;
      if (!needle) return true;
      return [key.student_name, key.phone ?? "", key.code, key.note ?? ""].some((field) =>
        field.toLowerCase().includes(needle),
      );
    });
  }, [keys, query, filter]);

  if (phase === "loading") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" aria-label="جارٍ التحميل" />
      </main>
    );
  }

  if (phase === "login") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="w-full max-w-sm rounded-xl border border-white/10 bg-sheet p-6 shadow-sm">
          <h1 className="mb-3 flex items-end gap-2 text-lg font-semibold text-white"><Brand /> أدمن</h1>
          <p className="mb-4 text-[13.5px] text-slate-400">أدخل كلمة سر الإدارة.</p>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void login();
            }}
            className={inputStyles}
            placeholder="كلمة السر"
            dir="ltr"
          />
          {error ? (
            <p role="alert" className="mt-3 text-[13.5px] text-pen-dark">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void login()}
            disabled={busy || !password}
            className={buttonStyles("primary", "md", "mt-4 w-full")}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            دخول
          </button>
        </div>
      </main>
    );
  }

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "الكل", count: stats.total },
    { id: "active", label: "فعّال", count: stats.active },
    { id: "soon", label: "ينتهي قريبًا", count: stats.soon },
    { id: "expired", label: "منتهي", count: stats.expired },
    { id: "disabled", label: "موقوف", count: stats.disabled },
  ];

  return (
    <main className="min-h-screen bg-paper px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-end gap-2 text-xl font-semibold text-white"><Brand /> أدمن</h1>
            <p className="text-[13px] text-slate-400">إدارة الاشتراكات والكتب</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void load()} className={buttonStyles("secondary", "sm")}>
              <RefreshCw className="h-3.5 w-3.5" />
              تحديث
            </button>
            <button type="button" onClick={() => void logout()} className={buttonStyles("ghost", "sm")}>
              <LogOut className="h-3.5 w-3.5" />
              خروج
            </button>
          </div>
        </header>

        {error ? (
          <p role="alert" className="mb-4 rounded-md border border-rose-400/30 bg-rose-500/[0.07] px-3 py-2 text-[13.5px] text-rose-500">
            {error}
          </p>
        ) : null}

        <nav className="mb-4 flex flex-wrap gap-2">
          {(
            [
              ["keys", "الطلاب والمفاتيح"],
              ["books", "مراجعة المواد"],
              ["shelf", "رف الكتب"],
              ["health", "صحة النظام"],
              ["reminders", "التذكيرات"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={buttonStyles(tab === id ? "primary" : "secondary", "md")}>{label}</button>
          ))}
          {tab === "keys" ? <button type="button" onClick={exportCsv} className={buttonStyles("ghost", "sm", "mr-auto")}>تصدير Excel (CSV)</button> : null}
        </nav>
        {tab === "books" ? <BooksAdmin /> : tab === "shelf" ? <ShelfAdmin /> : tab === "health" ? <HealthAdmin /> : tab === "reminders" ? <RemindersAdmin /> : (<>
        <section className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[
            { label: "كل المفاتيح", value: stats.total },
            { label: "فعّال", value: stats.active + stats.soon },
            { label: "ينتهي خلال 3 أيام", value: stats.soon },
            { label: "منتهي أو موقوف", value: stats.expired + stats.disabled },
            { label: "وصلوا حد اليوم", value: keys.filter((k) => (k.key_usage?.[0]?.ai_calls ?? 0) >= k.daily_ai_limit).length },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="text-[12.5px] text-slate-400">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold text-white">{item.value}</p>
            </div>
          ))}
        </section>

        <section className="mb-5 rounded-xl border border-white/10 bg-sheet p-4">
          <h2 className="mb-3 flex items-center gap-2 text-[15px] font-medium text-white">
            <Plus className="h-4 w-4 text-brand" />
            مفتاح جديد
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input className={inputStyles} placeholder="اسم الطالب" value={name} onChange={(event) => setName(event.target.value)} />
            <input
              className={inputStyles}
              placeholder="رقم الهاتف (اختياري)"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              dir="ltr"
              inputMode="tel"
            />
            <select className={inputStyles} value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="مدة الاشتراك">
              {DURATIONS.map((item) => (
                <option key={item.days} value={item.days}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              className={inputStyles}
              value={maxDevices}
              onChange={(event) => setMaxDevices(Number(event.target.value))}
              aria-label="عدد الأجهزة المسموحة"
            >
              {[1, 2, 3, 4, 5].map((count) => (
                <option key={count} value={count}>
                  {count === 1 ? "جهاز واحد" : `${count} أجهزة`}
                </option>
              ))}
            </select>
            <input className={inputStyles} placeholder="ملاحظة (اختياري)" value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
          <button type="button" onClick={() => void createKey()} disabled={busy} className={buttonStyles("primary", "md", "mt-3")}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            إنشاء المفتاح
          </button>

          {created ? (
            <div className="mt-4 rounded-lg border border-brand/30 bg-brand/[0.06] p-3.5">
              <p className="text-[13px] text-slate-400">تم إنشاء مفتاح {created.student_name}:</p>
              <p dir="ltr" className="my-2 select-all text-center text-lg font-semibold tracking-wider text-white">
                {created.code}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => void copy(created.code)} className={buttonStyles("secondary", "sm")}>
                  {copied === created.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  نسخ المفتاح
                </button>
                <a href={whatsappLink(created)} target="_blank" rel="noopener noreferrer" className={buttonStyles("gold", "sm")}>
                  <MessageCircle className="h-3.5 w-3.5" />
                  إرسال واتساب
                </a>
              </div>
            </div>
          ) : null}
        </section>

        <section className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className={`${inputStyles} pr-9`}
              placeholder="بحث بالاسم أو الهاتف أو المفتاح"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`focus-ring rounded-full border px-3 py-1.5 text-[12.5px] transition-colors ${
                  filter === item.id
                    ? "border-brand bg-brand/10 text-white"
                    : "border-white/15 text-slate-400 hover:text-white"
                }`}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-3">
          {visible.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-sheet p-6 text-center text-[14px] text-slate-400">
              {keys.length === 0 ? "ما في مفاتيح بعد. أنشئ أول مفتاح من الأعلى." : "ما في نتائج مطابقة."}
            </p>
          ) : null}

          {visible.map((key) => {
            const status = statusOf(key);
            const devices = key.key_devices ?? [];
            const aiToday = key.key_usage?.[0]?.ai_calls ?? 0;
            const aiLeft = Math.max(0, key.daily_ai_limit - aiToday);
            const isWorking = working === key.id;
            return (
              <article key={key.id} className="rounded-xl border border-white/10 bg-sheet p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-medium text-white">{key.student_name}</h3>
                    <p dir="ltr" className="text-start text-[12.5px] text-slate-400">
                      {key.phone || "بدون رقم"}
                    </p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[12px] ${STATUS_STYLE[status]}`}>
                    {STATUS_LABEL[status]}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <code dir="ltr" className="select-all rounded-md border border-white/15 px-2.5 py-1 text-[13px] tracking-wide text-white">
                    {key.code}
                  </code>
                  <button type="button" onClick={() => void copy(key.code)} className={buttonStyles("ghost", "sm")}>
                    {copied === key.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    نسخ
                  </button>
                </div>

                <dl className="mt-3 grid gap-x-4 gap-y-1 text-[13px] text-slate-400 sm:grid-cols-3">
                  <div>
                    <dt className="inline">ينتهي: </dt>
                    <dd className="inline text-slate-200">{formatDate(key.expires_at)}</dd>
                    <span className="text-slate-500"> ({daysLeftOf(key)} يوم)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Smartphone className="h-3.5 w-3.5" />
                    <dd className="text-slate-200">
                      {devices.length} / {key.max_devices} أجهزة
                    </dd>
                  </div>
                  <div>
                    <dt className="inline">الذكاء الاصطناعي اليوم: </dt>
                    <dd className="inline text-slate-200">
                      {aiToday} / {key.daily_ai_limit >= 1_000_000 ? "بلا حد" : key.daily_ai_limit}
                      {key.daily_ai_limit < 1_000_000 && key.daily_ai_limit > 0
                        ? ` (${Math.min(100, Math.round((aiToday / key.daily_ai_limit) * 100))}%)`
                        : ""}
                    </dd>
                    <span
                      className={`ms-1.5 rounded-full border px-2 py-0.5 text-[12px] ${
                        aiLeft === 0
                          ? "border-rose-400/30 bg-rose-500/10 text-rose-500"
                          : aiLeft <= key.daily_ai_limit * 0.1
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                      }`}
                    >
                      {aiLeft === 0 ? "انتهى حد اليوم" : key.daily_ai_limit >= 1_000_000 ? "بلا حد" : `المتبقي ${aiLeft}`}
                    </span>
                  </div>
                </dl>
                {key.note ? <p className="mt-2 text-[13px] text-slate-400">ملاحظة: {key.note}</p> : null}
                {devices.length > 0 ? (
                  <p className="mt-1 text-[12px] text-slate-500">آخر استخدام: {formatDate(devices.map((d) => d.last_seen).sort().reverse()[0] ?? "")}</p>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                  {DURATIONS.map((item) => (
                    <button
                      key={item.days}
                      type="button"
                      disabled={isWorking}
                      onClick={() => void run(key.id, { action: "renew", id: key.id, days: item.days })}
                      className={buttonStyles("secondary", "sm")}
                    >
                      تجديد +{item.days === 1 ? "يوم" : `${item.days} يوم`}
                    </button>
                  ))}
                  <a href={whatsappLink(key)} target="_blank" rel="noopener noreferrer" className={buttonStyles("gold", "sm")}>
                    <MessageCircle className="h-3.5 w-3.5" />
                    واتساب
                  </a>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => {
                      const value = window.prompt(`الحد اليومي لـ ${key.student_name} (بين 10 و100000، أو اكتب 0 لـ «بلا حد»)`, key.daily_ai_limit >= 1_000_000 ? "0" : String(key.daily_ai_limit));
                      if (value !== null) void run(key.id, { action: "update", id: key.id, daily_ai_limit: Number(value) === 0 ? 1_000_000 : Number(value) });
                    }}
                    className={buttonStyles("secondary", "sm")}
                  >
                    تعديل الحد اليومي
                  </button>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => {
                      const value = window.prompt(`عدد الأجهزة المسموحة لـ ${key.student_name} (من 1 إلى 10)`, String(key.max_devices));
                      if (value !== null) void run(key.id, { action: "update", id: key.id, max_devices: Number(value) });
                    }}
                    className={buttonStyles("secondary", "sm")}
                  >
                    تعديل الأجهزة
                  </button>
                  <button
                    type="button"
                    disabled={isWorking || devices.length === 0}
                    onClick={() => void run(key.id, { action: "reset_devices", id: key.id })}
                    className={buttonStyles("secondary", "sm")}
                  >
                    تصفير الجهاز
                  </button>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => void run(key.id, { action: "toggle", id: key.id, active: !key.is_active })}
                    className={buttonStyles("secondary", "sm")}
                  >
                    {key.is_active ? "إيقاف" : "تفعيل"}
                  </button>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => {
                      if (window.confirm(`حذف مفتاح ${key.student_name} نهائيًا؟`)) {
                        void run(key.id, { action: "delete", id: key.id });
                      }
                    }}
                    className={buttonStyles("danger", "sm", "mr-auto")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف
                  </button>
                </div>
              </article>
            );
          })}
        </section>
        </>)}
      </div>
    </main>
  );
}
