/**
 * إدارة محتوى رفّ الكتب من لوحة الأدمن عبر GitHub Contents API:
 * الكتب ملفات JSON داخل content/library/books، والتعديل هنا = commit على الريبو →
 * Netlify يعيد البناء تلقائيًا (prebuild يبني public/library/index.json و search.json).
 *
 * المتغيرات: GITHUB_TOKEN (صلاحية Contents: Read and write)، GITHUB_REPOSITORY (owner/repo)،
 * واختياريًا GITHUB_BRANCH (وإلا يُستخدم git ref/الفرع الافتراضي).
 */
import type { BookFile } from "@/lib/shelf/types";
import { AiError } from "./ai";

const API = "https://api.github.com";
const BOOKS_DIR = "content/library/books";
const CATEGORIES_PATH = "public/library/categories.json";

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

function resolveRepo(): string {
  const explicit = env("GITHUB_REPOSITORY") || env("GITHUB_REPO");
  if (explicit) {
    return explicit
      .replace(/^https?:\/\/github\.com\//i, "")
      .replace(/\.git$/i, "")
      .replace(/^\/+|\/+$/g, "");
  }
  const netlifyUrl = env("REPOSITORY_URL");
  const match = netlifyUrl.match(/github\.com[/:]([^/]+\/[^/#?]+)/i);
  if (match) return match[1].replace(/\.git$/i, "");
  return "";
}

export interface GithubLibraryConfig {
  configured: boolean;
  repo: string;
  branch: string;
  missing: string[];
}

export function getGithubLibraryConfig(): GithubLibraryConfig {
  const token = env("GITHUB_TOKEN");
  const repo = resolveRepo();
  const missing: string[] = [];
  if (!token) missing.push("GITHUB_TOKEN");
  if (!repo) missing.push("GITHUB_REPOSITORY");
  return {
    configured: missing.length === 0,
    repo,
    branch: env("GITHUB_BRANCH") || env("GIT_COMMIT_REF") || "",
    missing,
  };
}

function requireConfig(): GithubLibraryConfig {
  const config = getGithubLibraryConfig();
  if (!config.configured) {
    throw new AiError(
      `إدارة محتوى الرف تحتاج ضبط ${config.missing.join(" و ")} في متغيرات بيئة Netlify ثم إعادة النشر.`,
      { code: "GITHUB_NOT_CONFIGURED", status: 503 },
    );
  }
  return config;
}

let branchCache: { repo: string; branch: string } | null = null;

async function branchOf(config: GithubLibraryConfig): Promise<string> {
  if (config.branch) return config.branch;
  if (branchCache?.repo === config.repo) return branchCache.branch;
  const info = await githubJson<{ default_branch?: string }>(`/repos/${config.repo}`);
  const branch = info.default_branch || "main";
  branchCache = { repo: config.repo, branch };
  return branch;
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function githubFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = env("GITHUB_TOKEN");
  if (!token) {
    throw new AiError("GITHUB_TOKEN غير مضبوط على الخادم.", {
      code: "GITHUB_NOT_CONFIGURED",
      status: 503,
    });
  }
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "fahimni-admin",
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new AiError("تعذّر الاتصال بـ GitHub. تحقق من الشبكة ثم أعد المحاولة.", {
      code: "GITHUB_UNREACHABLE",
      status: 502,
    });
  }
  if (!response.ok) {
    let detail = "";
    try {
      const data = (await response.json()) as { message?: string };
      detail = data.message ?? "";
    } catch {
      /* ignore */
    }
    const message =
      response.status === 401 || response.status === 403
        ? "توكن GitHub غير صالح أو لا يملك صلاحية Contents: Read and write على المستودع."
        : response.status === 404
          ? "لم يُعثر على المستودع أو الملف أو الفرع في GitHub."
          : response.status === 409
            ? "الملف تغيّر من مكان آخر (تعارض). أعد تحميل القائمة ثم أعد المحاولة."
            : `رفض GitHub العملية (${response.status}). ${detail}`.trim();
    throw new AiError(message, { code: `GITHUB_HTTP_${response.status}`, status: 502 });
  }
  return response;
}

async function githubJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await githubFetch(path, init);
  return (await response.json()) as T;
}

interface GhContent {
  content?: string;
  sha: string;
  encoding?: string;
}

export interface RemoteFile {
  text: string;
  sha: string;
}

export async function readRepoFile(path: string, branch: string): Promise<RemoteFile | null> {
  const config = requireConfig();
  const resolvedBranch = branch || (await branchOf(config));
  const response = await githubFetch(
    `/repos/${config.repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(resolvedBranch)}`,
  ).catch((error) => {
    if (error instanceof AiError && error.code === "GITHUB_HTTP_404") return null;
    throw error;
  });
  if (!response) return null;
  // githubFetch throws on 404؛ لذلك المسار أعلاه لا يعيد null إلا عبر catch
  const data = (await response.json()) as GhContent;
  const text = data.content ? Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf8") : "";
  return { text, sha: data.sha };
}

async function readRepoFileOrNull(path: string, branch: string): Promise<RemoteFile | null> {
  try {
    return await readRepoFile(path, branch);
  } catch (error) {
    if (error instanceof AiError && error.code === "GITHUB_HTTP_404") return null;
    throw error;
  }
}

export interface GithubBookSummary {
  file: string;
  id: string;
  title: string;
  subject: string;
  categoryId: string;
  hidden: boolean;
  pages: number;
  quizCount: number;
  translations: string[];
  sha: string;
  error?: string;
}

export interface GithubLibrarySnapshot {
  config: GithubLibraryConfig;
  branch: string;
  books: GithubBookSummary[];
  categories: unknown[];
  categoriesSha: string | null;
}

interface GhDirEntry {
  name: string;
  path: string;
  sha: string;
  type: string;
}

export async function getGithubLibrarySnapshot(): Promise<GithubLibrarySnapshot> {
  const config = requireConfig();
  const branch = await branchOf(config);

  let entries: GhDirEntry[] = [];
  try {
    const data = await githubJson<GhDirEntry[] | GhDirEntry>(
      `/repos/${config.repo}/contents/${encodePath(BOOKS_DIR)}?ref=${encodeURIComponent(branch)}`,
    );
    entries = Array.isArray(data) ? data : [];
  } catch (error) {
    if (!(error instanceof AiError && error.code === "GITHUB_HTTP_404")) throw error;
  }

  const jsonFiles = entries.filter((entry) => entry.type === "file" && entry.name.endsWith(".json"));
  const books: GithubBookSummary[] = [];
  for (const entry of jsonFiles) {
    try {
      const file = await readRepoFileOrNull(`${BOOKS_DIR}/${entry.name}`, branch);
      if (!file) continue;
      const parsed = JSON.parse(file.text) as Partial<BookFile>;
      const meta = parsed.meta ?? ({} as BookFile["meta"]);
      books.push({
        file: entry.name,
        id: meta.id ?? entry.name.replace(/\.json$/, ""),
        title: meta.title ?? entry.name,
        subject: meta.subject ?? "",
        categoryId: meta.categoryId ?? "",
        hidden: meta.hidden === true,
        pages: Array.isArray(parsed.pages) ? parsed.pages.length : 0,
        quizCount: Array.isArray(parsed.quiz) ? parsed.quiz.length : 0,
        translations: Object.keys(parsed.translations ?? {}),
        sha: file.sha,
      });
    } catch (error) {
      books.push({
        file: entry.name,
        id: entry.name.replace(/\.json$/, ""),
        title: entry.name,
        subject: "",
        categoryId: "",
        hidden: false,
        pages: 0,
        quizCount: 0,
        translations: [],
        sha: entry.sha,
        error: error instanceof Error ? error.message.slice(0, 200) : "خطأ في القراءة",
      });
    }
  }
  books.sort((a, b) => a.title.localeCompare(b.title, "ar"));

  let categories: unknown[] = [];
  let categoriesSha: string | null = null;
  try {
    const file = await readRepoFileOrNull(CATEGORIES_PATH, branch);
    if (file) {
      categoriesSha = file.sha;
      const parsed = JSON.parse(file.text) as { categories?: unknown[] };
      categories = Array.isArray(parsed.categories) ? parsed.categories : [];
    }
  } catch {
    /* categories.json غير موجود أو تالف */
  }

  return { config, branch, books, categories, categoriesSha };
}

export async function getGithubBranch(): Promise<string> {
  const config = requireConfig();
  return branchOf(config);
}

export async function readGithubBook(
  id: string,
  branch: string,
): Promise<{ book: BookFile; sha: string; raw: string } | null> {
  const file = await readRepoFileOrNull(`${BOOKS_DIR}/${id}.json`, branch);
  if (!file) return null;
  let book: BookFile;
  try {
    book = JSON.parse(file.text) as BookFile;
  } catch {
    throw new AiError("ملف الكتاب في GitHub ليس JSON صالحًا.", { code: "BAD_BOOK_JSON", status: 422 });
  }
  return { book, sha: file.sha, raw: file.text };
}

export interface GithubCommitResult {
  commitSha: string;
  commitUrl: string;
  fileSha: string;
}

interface GhPutResponse {
  content?: { sha?: string };
  commit?: { sha?: string; html_url?: string };
}

export async function saveGithubBook(
  book: BookFile,
  branch: string,
  message?: string,
): Promise<GithubCommitResult> {
  const config = requireConfig();
  const resolvedBranch = branch || (await branchOf(config));
  const id = book.meta.id;
  const path = `${BOOKS_DIR}/${id}.json`;
  const existing = await readRepoFileOrNull(path, resolvedBranch);
  const content = `${JSON.stringify(book, null, 2)}\n`;
  const body: Record<string, unknown> = {
    message: message || `${existing ? "content(library): تحديث" : "content(library): إضافة"} كتاب «${book.meta.title}»`,
    content: Buffer.from(content, "utf8").toString("base64"),
    branch: resolvedBranch,
  };
  if (existing) body.sha = existing.sha;
  const data = await githubJson<GhPutResponse>(
    `/repos/${config.repo}/contents/${encodePath(path)}`,
    { method: "PUT", body: JSON.stringify(body) },
  );
  return {
    commitSha: data.commit?.sha ?? "",
    commitUrl: data.commit?.html_url ?? "",
    fileSha: data.content?.sha ?? "",
  };
}

export async function deleteGithubFile(path: string, sha: string, branch: string, message: string): Promise<void> {
  const config = requireConfig();
  await githubJson(`/repos/${config.repo}/contents/${encodePath(path)}`, {
    method: "DELETE",
    body: JSON.stringify({ message, sha, branch }),
  });
}

export async function deleteGithubBook(id: string, branch: string): Promise<void> {
  const path = `${BOOKS_DIR}/${id}.json`;
  const file = await readRepoFileOrNull(path, branch);
  if (!file) throw new AiError("الكتاب غير موجود في المستودع.", { code: "NOT_FOUND", status: 404 });
  await deleteGithubFile(path, file.sha, branch, `content(library): حذف كتاب ${id}`);
}

export async function saveGithubCategories(value: unknown, branch: string): Promise<GithubCommitResult> {
  const config = requireConfig();
  const resolvedBranch = branch || (await branchOf(config));
  const existing = await readRepoFileOrNull(CATEGORIES_PATH, resolvedBranch);
  const body: Record<string, unknown> = {
    message: "content(library): تحديث تصنيفات الرف",
    content: Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8").toString("base64"),
    branch: resolvedBranch,
  };
  if (existing) body.sha = existing.sha;
  const data = await githubJson<GhPutResponse>(
    `/repos/${config.repo}/contents/${encodePath(CATEGORIES_PATH)}`,
    { method: "PUT", body: JSON.stringify(body) },
  );
  return {
    commitSha: data.commit?.sha ?? "",
    commitUrl: data.commit?.html_url ?? "",
    fileSha: data.content?.sha ?? "",
  };
}
