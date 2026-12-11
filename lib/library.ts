import type { PageExplanation, StudySession } from "./types";

/**
 * Personal library: lectures saved in this browser (IndexedDB). Nothing leaves the device.
 * Two stores: a small "meta" record for the shelf and the full "sessions" record to reopen.
 */
const DB_NAME = "fahimni-library";
const META = "meta";
const SESSIONS = "sessions";

export interface LectureMeta {
  id: string;
  title: string;
  pageCount: number;
  selectedFrom: number;
  selectedTo: number;
  doneCount: number;
  total: number;
  updatedAt: string;
}

export function lectureId(session: Pick<StudySession, "fileName" | "fileSize" | "selectedFrom" | "selectedTo" | "mode">): string {
  const source = `${session.fileName}|${session.fileSize}|${session.selectedFrom}|${session.selectedTo}|${session.mode}`;
  let hash = 5381;
  for (let i = 0; i < source.length; i += 1) hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
  return `l${(hash >>> 0).toString(36)}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no-indexeddb"));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: "id" });
      if (!db.objectStoreNames.contains(SESSIONS)) db.createObjectStore(SESSIONS, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Pages that were mid-flight when the tab closed go back to "pending" so they resume on open. */
function normalizeItems(items: PageExplanation[]): PageExplanation[] {
  return items.map((item) =>
    item.status === "loading" ? { ...item, status: "pending" as const, error: undefined } : item,
  );
}

export async function saveLecture(session: StudySession): Promise<void> {
  try {
    const db = await openDb();
    const items = session.pageExplanations;
    const meta: LectureMeta = {
      id: lectureId(session),
      title: session.fileName.replace(/\.pdf$/i, ""),
      pageCount: session.pageCount,
      selectedFrom: session.selectedFrom,
      selectedTo: session.selectedTo,
      doneCount: items.filter((item) => item.status === "done" || item.status === "empty").length,
      total: items.length,
      updatedAt: new Date().toISOString(),
    };
    const record = { ...session, id: meta.id, pageExplanations: normalizeItems(items) };
    const tx = db.transaction([META, SESSIONS], "readwrite");
    tx.objectStore(META).put(meta);
    tx.objectStore(SESSIONS).put(record);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Storage can be blocked (private mode) or full; the library is a convenience, never required.
  }
}

export async function listLectures(): Promise<LectureMeta[]> {
  try {
    const db = await openDb();
    const all = await wrap(db.transaction(META).objectStore(META).getAll() as IDBRequest<LectureMeta[]>);
    db.close();
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function loadLecture(id: string): Promise<StudySession | null> {
  try {
    const db = await openDb();
    const record = (await wrap(db.transaction(SESSIONS).objectStore(SESSIONS).get(id))) as
      | (StudySession & { id: string })
      | undefined;
    db.close();
    if (!record) return null;
    return { ...record, pageExplanations: normalizeItems(record.pageExplanations) };
  } catch {
    return null;
  }
}

export async function deleteLecture(id: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction([META, SESSIONS], "readwrite");
    tx.objectStore(META).delete(id);
    tx.objectStore(SESSIONS).delete(id);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}
