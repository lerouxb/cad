import { migrateDoc } from "./migrations";
import type { Doc } from "./types";

export interface LocalFileEntry {
  id: string;
  name: string;
  featureCount: number;
  updatedAt: number;
  revision: string;
}

export function serializeDoc(doc: Doc): string {
  return JSON.stringify(doc);
}

export function deserializeDoc(text: string): Doc | null {
  try { return migrateDoc(JSON.parse(text)); } catch { return null; }
}

const activeKey = "cad.active";
const stores = ["documents", "entries", "settings"];
let connection: Promise<IDBDatabase> | undefined;
const revisions = new Map<string, string | undefined>();
const lastSaved = new Map<string, WeakRef<Doc>>();

function db(): Promise<IDBDatabase> {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("cad-library", 1);
    req.onupgradeneeded = () => { for (const name of stores) req.result.createObjectStore(name); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Save interrupted."));
  });
}

function write(tx: IDBTransaction, doc: Doc, updatedAt = Date.now()) {
  const entry: LocalFileEntry = { id: doc.id, name: doc.name, featureCount: doc.features.length, updatedAt, revision: crypto.randomUUID() };
  tx.objectStore("documents").put(doc, doc.id);
  tx.objectStore("entries").put(entry, doc.id);
  return entry.revision;
}

async function migrateLibrary(database: IDBDatabase) {
  const keys = Object.keys(localStorage).filter(key => key.startsWith("cad.file.") || key === "cad.doc");
  if (!keys.length) return;
  const docs = new Map<string, Doc>();
  const migrated = new Map<string, string>();
  const timestamps = new Map<string, number>();
  try {
    const index = JSON.parse(localStorage.getItem("cad.files") ?? "[]");
    if (Array.isArray(index)) for (const entry of index) {
      if (typeof entry?.id === "string" && Number.isFinite(entry.updatedAt)) timestamps.set(entry.id, entry.updatedAt);
    }
  } catch { /* The individual files remain recoverable without the old index. */ }
  let active: string | undefined;
  // The old active save can be newer than its library copy after a quota failure.
  for (const key of keys.sort((a, b) => Number(a === "cad.doc") - Number(b === "cad.doc"))) {
    const text = localStorage.getItem(key) ?? "";
    const doc = deserializeDoc(text);
    if (!doc) continue;
    docs.set(doc.id, doc);
    migrated.set(key, text);
    if (key === "cad.doc") active = doc.id;
  }
  const tx = database.transaction(stores, "readwrite");
  for (const doc of docs.values()) {
    const req = tx.objectStore("entries").getKey(doc.id);
    req.onsuccess = () => { if (!req.result) write(tx, doc, timestamps.get(doc.id)); };
  }
  if (active) tx.objectStore("settings").put(active, activeKey);
  await committed(tx);
  for (const [key, text] of migrated) {
    if (localStorage.getItem(key) === text) localStorage.removeItem(key);
  }
  localStorage.removeItem("cad.files");
}

export async function loadDoc(): Promise<Doc | null> {
  const database = await db();
  await migrateLibrary(database);
  const recent = await read(database.transaction("settings").objectStore("settings").get(activeKey));
  const id = sessionStorage.getItem(activeKey) ?? recent;
  return id ? loadLocalFile(id) : null;
}

export async function loadFileIndex(): Promise<LocalFileEntry[]> {
  const entries = await read((await db()).transaction("entries").objectStore("entries").getAll());
  return (entries as LocalFileEntry[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Remember the version opened by this tab. The saved payload and revision are one snapshot. */
export async function loadLocalFile(id: string): Promise<Doc | null> {
  const tx = (await db()).transaction(["entries", "documents"]);
  const [entry, raw] = await Promise.all([read(tx.objectStore("entries").get(id)), read(tx.objectStore("documents").get(id))]);
  const doc = migrateDoc(raw);
  revisions.set(id, entry?.revision);
  if (doc) lastSaved.set(doc.id, new WeakRef(doc));
  return doc;
}

export type SaveResult = "saved" | "conflict" | "unavailable";

/** IndexedDB serializes read-write transactions across tabs. Read the expected
 * revision and replace both records in the same transaction. */
export async function saveDoc(doc: Doc, replaceRevision?: string | null): Promise<SaveResult> {
  try {
    const database = await db();
    const tx = database.transaction(stores, "readwrite");
    const done = committed(tx);
    const req = tx.objectStore("entries").get(doc.id);
    let result: SaveResult = "saved";
    let revision: string | undefined;
    req.onsuccess = () => {
      const current: LocalFileEntry | undefined = req.result;
      if (doc !== lastSaved.get(doc.id)?.deref() && current?.revision !== (replaceRevision === undefined ? revisions.get(doc.id) : replaceRevision ?? undefined)) {
        result = "conflict";
        return;
      }
      try {
        if (doc !== lastSaved.get(doc.id)?.deref()) revision = write(tx, doc);
        tx.objectStore("settings").put(doc.id, activeKey);
      } catch {
        result = "unavailable";
        try { tx.abort(); } catch { /* Already aborted by the browser. */ }
      }
    };
    await done;
    if (result === "saved") {
      if (revision) revisions.set(doc.id, revision);
      lastSaved.set(doc.id, new WeakRef(doc));
      sessionStorage.setItem(activeKey, doc.id);
    }
    return result;
  } catch { return "unavailable"; }
}

export async function deleteLocalFile(entry: LocalFileEntry): Promise<boolean> {
  const tx = (await db()).transaction(stores, "readwrite");
  const done = committed(tx);
  const req = tx.objectStore("entries").get(entry.id);
  let removed = false;
  req.onsuccess = () => {
    if (req.result?.revision !== entry.revision) return;
    tx.objectStore("documents").delete(entry.id);
    tx.objectStore("entries").delete(entry.id);
    removed = true;
  };
  await done;
  return removed;
}
