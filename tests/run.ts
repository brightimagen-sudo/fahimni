/**
 * اختبارات خفيفة (بلا إطار) لمنطق الميزات الجديدة. التشغيل: npm run test
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { isSrsDue, reviewSrs, srsCardKey, summarizeSrs } from "../lib/srs";
import { PAGE_CHUNK_CHARS, meaningfulLength, splitPageText } from "../lib/text";
import { buildDocxBlob, markdownToDocxBody } from "../lib/docx";
import { normalizeBookForSave, validateBookFile, validateCategories } from "../lib/shelf/validate";

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

const DAY = 86_400_000;
const now = Date.UTC(2026, 0, 1, 12, 0, 0);

async function main() {
await test("SRS: بطاقة جديدة + عرفت = غدًا", () => {
  const state = reviewSrs(undefined, "good", now);
  assert.equal(state.intervalDays, 1);
  assert.equal(state.reps, 1);
  assert.equal(Date.parse(state.due), now + DAY);
  assert.equal(isSrsDue(state, now + 1), false);
  assert.equal(isSrsDue(state, now + DAY), true);
});

await test("SRS: عرفت ثم عرفت = 3 أيام ثم تكبر الفترة", () => {
  const first = reviewSrs(undefined, "good", now);
  const second = reviewSrs(first, "good", now + DAY);
  assert.equal(second.intervalDays, 3);
  assert.equal(second.reps, 2);
  const third = reviewSrs(second, "good", now + 4 * DAY);
  assert.equal(third.intervalDays, 8);
  assert.ok(third.ease > 2.4);
});

await test("SRS: لم أعرفها تعيد البطاقة بعد 10 دقائق وتُحصي التعثر", () => {
  const state = reviewSrs(undefined, "again", now);
  assert.equal(state.intervalDays, 0);
  assert.equal(state.reps, 0);
  assert.equal(state.lapses, 1);
  assert.equal(Date.parse(state.due) - now, 10 * 60_000);
  assert.ok(state.ease < 2.5);
});

await test("SRS: صعبة/سهلة تعدّلان الجدول", () => {
  const hard = reviewSrs(undefined, "hard", now);
  assert.equal(hard.intervalDays, 1);
  const easy = reviewSrs(undefined, "easy", now);
  assert.equal(easy.intervalDays, 3);
  assert.ok(easy.ease > 2.5);
});

await test("SRS: ملخص الدفتر يحسب المستحق والجديد والمتقن", () => {
  const cards = [{ front: "Alpha" }, { front: "Beta" }];
  const alpha = reviewSrs(undefined, "good", now);
  const summary = summarizeSrs(cards, { [srsCardKey(cards[0])]: alpha }, now + 1);
  assert.equal(summary.total, 2);
  assert.equal(summary.due, 1, "البطاقة الجديدة فقط مستحقة");
  assert.equal(summary.newCount, 1);
  assert.equal(summary.mastered, 0);
  assert.ok(summary.nextDue);
});

await test("تقسيم الصفحة الطويلة: لا فقدان ولا جزء أكبر من الحد", () => {
  const line = "هذا سطر تجريبي طويل لاختبار تقسيم الصفحة ".repeat(2);
  const long = Array.from({ length: 420 }, (_, i) => `${i} ${line}`).join("\n");
  assert.ok(long.length > PAGE_CHUNK_CHARS * 2);
  const parts = splitPageText(long);
  assert.ok(parts.length >= 3);
  for (const part of parts) assert.ok(part.length <= 11_900);
  assert.equal(meaningfulLength(parts.join("\n")), meaningfulLength(long));
});

await test("تقسيم سطر واحد ضخم بلا حدود أسطر", () => {
  const huge = "x".repeat(PAGE_CHUNK_CHARS * 2 + 37);
  const parts = splitPageText(huge);
  // الجزء الأخير الصغير (37 حرفًا) اندمج مع السابق ما دام المجموع تحت سقف الخادم.
  assert.equal(parts.length, 2);
  assert.equal(meaningfulLength(parts.join("")), meaningfulLength(huge));
  for (const part of parts) assert.ok(part.length <= 11_900);
});

await test("الصفحة القصيرة تُرسل كما هي", () => {
  assert.deepEqual(splitPageText("نص قصير"), ["نص قصير"]);
});

await test("DOCX: Markdown يتحول إلى عناصر Word", () => {
  const md = [
    "# عنوان الملاحظة",
    "",
    "> سطر اقتباس",
    "",
    "## صفحة 1 — الاختبار",
    "",
    "- **نقطة مهمة** فيها تفاصيل",
    "",
    "| عمود أ | عمود ب |",
    "|---|---|",
    "| 1 | 2 |",
  ].join("\n");
  const body = markdownToDocxBody(md);
  assert.ok(body.includes("Heading1"));
  assert.ok(body.includes("Heading2"));
  assert.ok(body.includes("<w:b/>"));
  assert.ok(body.includes("عنوان الملاحظة"));
  assert.ok(body.includes("عمود أ"));
  assert.ok(body.includes("<w:bidi/>"));
  assert.ok(!body.includes("<script"));
});

await test("DOCX: الملف الناتج حزمة Office صالحة العناصر", async () => {
  const blob = await buildDocxBlob("# اختبار\n\n- بند **عريض**\n\nنص عربي & رموز < >\n");
  assert.ok(blob.size > 500);
  const buffer = Buffer.from(await blob.arrayBuffer());
  const zip = await JSZip.loadAsync(buffer);
  for (const name of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels"]) {
    assert.ok(zip.file(name), `missing ${name}`);
  }
  const documentXml = await zip.file("word/document.xml")!.async("string");
  assert.ok(documentXml.includes("<w:document"));
  assert.ok(documentXml.includes("عربي &amp; رموز &lt; &gt;"));
  const styles = await zip.file("word/styles.xml")!.async("string");
  assert.ok(styles.includes("Heading1"));
});

await test("تحقق الكتب: النموذج الصالح يمر", async () => {
  const raw = await readFile("content/library/books/clutch-sample.json", "utf8");
  const file = JSON.parse(raw);
  assert.deepEqual(validateBookFile(file, "clutch-sample.json"), []);
});

await test("تحقق الكتب: يمسك id/صفحة/سؤال خاطئ", async () => {
  const raw = await readFile("content/library/books/clutch-sample.json", "utf8");
  const file = JSON.parse(raw);
  const broken = {
    ...file,
    meta: { ...file.meta, id: "BAD ID" },
    quiz: [{ ...file.quiz[0], page: 999, type: "mcq", options: ["خيار واحد"], answerIndex: 5 }],
  };
  const errors = validateBookFile(broken, "bad.json");
  assert.ok(errors.some((error) => error.includes("meta.id")));
  assert.ok(errors.some((error) => error.includes("صفحة غير موجودة")));
  assert.ok(errors.some((error) => error.includes("answerIndex")));
});

await test("تحقق التصنيفات و normalize", () => {
  assert.deepEqual(validateCategories({ categories: [{ id: "automotive", title: "سيارات" }] }), []);
  assert.ok(validateCategories({ categories: [{ id: "x", title: "أ" }, { id: "x", title: "ب" }] }).length > 0);
  const rawBook = { meta: { id: "x", title: "t", hidden: false } } as never;
  const normalized = normalizeBookForSave(rawBook);
  assert.equal("hidden" in (normalized.meta as object), false);
});

await test("GitHub library: قراءة snapshot ثم حفظ (fetch محاكى)", async () => {
  const { getGithubLibrarySnapshot, saveGithubBook } = await import("../lib/server/githubLibrary");
  const raw = await readFile("content/library/books/clutch-sample.json", "utf8");
  const sample = JSON.parse(raw);
  process.env.GITHUB_TOKEN = "test-token";
  process.env.GITHUB_REPOSITORY = "owner/repo";
  process.env.GITHUB_BRANCH = "main";
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, method: init.method ?? "GET", body: typeof init.body === "string" ? init.body : undefined });
    if (url.includes("/contents/content/library/books?ref=main")) {
      return new Response(
        JSON.stringify([{ name: "clutch-sample.json", path: "content/library/books/clutch-sample.json", sha: "abc", type: "file" }]),
        { status: 200 },
      );
    }
    if (url.includes("/contents/content/library/books/clutch-sample.json?ref=main")) {
      return new Response(JSON.stringify({ content: Buffer.from(raw).toString("base64"), sha: "abc" }), { status: 200 });
    }
    if (url.includes("/contents/public/library/categories.json?ref=main")) {
      return new Response(
        JSON.stringify({
          content: Buffer.from(JSON.stringify({ categories: [{ id: "automotive", title: "سيارات" }] })).toString("base64"),
          sha: "catsha",
        }),
        { status: 200 },
      );
    }
    if ((init.method ?? "GET") === "PUT") {
      return new Response(
        JSON.stringify({ content: { sha: "newsha" }, commit: { sha: "commit123", html_url: "https://github.com/owner/repo/commit/commit123" } }),
        { status: 200 },
      );
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;

  try {
    const snapshot = await getGithubLibrarySnapshot();
    assert.equal(snapshot.books.length, 1);
    assert.equal(snapshot.books[0].id, "clutch-sample");
    assert.equal(snapshot.books[0].hidden, false);
    assert.equal(snapshot.categories.length, 1);
    assert.equal(snapshot.branch, "main");

    const result = await saveGithubBook(sample, "main");
    assert.equal(result.commitSha, "commit123");
    const put = calls.find((call) => call.method === "PUT");
    assert.ok(put, "PUT request missing");
    const sent = JSON.parse(put!.body!);
    assert.equal(sent.sha, "abc");
    assert.equal(sent.branch, "main");
    assert.ok(Buffer.from(sent.content, "base64").toString("utf8").includes('"clutch-sample"'));
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_REPOSITORY;
    delete process.env.GITHUB_BRANCH;
  }
});

await test("تذكيرات: تطبيع رقم الهاتف الأردني", async () => {
  const { normalizeWhatsAppPhone } = await import("../lib/server/reminders");
  assert.equal(normalizeWhatsAppPhone("0791234567"), "962791234567");
  assert.equal(normalizeWhatsAppPhone("+962 79 123 4567"), "962791234567");
  assert.equal(normalizeWhatsAppPhone("00962791234567"), "962791234567");
  assert.equal(normalizeWhatsAppPhone(""), "");
});

await test("تذكيرات: إرسال قالب واتساب يرسل الحمولة الصحيحة", async () => {
  process.env.WHATSAPP_TOKEN = "wa-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123456";
  process.env.WHATSAPP_TEMPLATE_LANG = "ar";
  const originalFetch = globalThis.fetch;
  let captured: { url: string; body: unknown; auth: string | null } | null = null;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    captured = {
      url: String(input),
      body: JSON.parse(String(init.body)),
      auth: new Headers(init.headers).get("authorization"),
    };
    return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const { sendWhatsAppTemplate } = await import("../lib/server/reminders");
    const result = await sendWhatsAppTemplate("962791234567", "fahimni_expiry", ["أحمد", "3", "20 كانون الأول", "https://site"]);
    assert.equal(result.ok, true);
    const sent = captured as { url: string; body: { template: { name: string; language: { code: string }; components: Array<{ parameters: unknown[] }> }; to: string; type: string }; auth: string | null } | null;
    assert.ok(sent);
    assert.ok(sent!.url.includes("/123456/messages"));
    assert.equal(sent!.auth, "Bearer wa-token");
    assert.equal(sent!.body.type, "template");
    assert.equal(sent!.body.to, "962791234567");
    assert.equal(sent!.body.template.name, "fahimni_expiry");
    assert.equal(sent!.body.template.language.code, "ar");
    assert.equal(sent!.body.template.components[0].parameters.length, 4);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_TEMPLATE_LANG;
  }
});

await test("امتحان: الصفحة الطويلة تُقسَّم ولا يُقتطع آخرها", async () => {
  const { planExamChunks, chunkText } = await import("../lib/exam");
  const longText = Array.from({ length: 400 }, (_, index) => `سطر رقم ${index} — معلومة مهمة عن الموضوع رقم ${index}.`).join("\n");
  const chunks = planExamChunks([{ pageNumber: 1, text: longText }], {
    count: 5,
    difficulty: "mixed",
    types: ["mcq"],
    from: 1,
    to: 1,
  });
  assert.ok(chunks.length >= 2, "long page should split into multiple segments");
  const all = chunks.map(chunkText).join("\n");
  assert.ok(all.includes("سطر رقم 399"));
  assert.equal(chunks.reduce((sum, chunk) => sum + chunk.count, 0), 5);
  assert.ok(chunks.every((chunk) => chunk.firstPage === 1 && chunk.lastPage === 1));
});

console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) console.error("Some tests failed.");
}

void main();
