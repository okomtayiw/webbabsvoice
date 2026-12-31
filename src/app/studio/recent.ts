import type { Stem } from "./mixer";

type Job = { id: string; name: string; date: number };
type SavedJob = Job & { files: Map<Stem, Blob> };
const limit = 10;

function openHistory() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("babs-audio", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("jobs", { keyPath: "id" });
      store.createIndex("recent", ["date", "name"]);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => () => T) {
  const db = await openHistory();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("jobs", mode);
      tx.onabort = () => reject(tx.error);
      const result = run(tx.objectStore("jobs"));
      tx.oncomplete = () => resolve(result());
    });
  } finally {
    db.close();
  }
}

// Read only index keys so listing history never loads the WAV files.
export function recentJobs() {
  return transaction("readonly", store => {
    const jobs: Job[] = [];
    const request = store.index("recent").openKeyCursor(null, "prev");
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const [date, name] = cursor.key as [number, string];
      jobs.push({ id: cursor.primaryKey as string, date, name });
      cursor.continue();
    };
    return () => jobs;
  });
}

export function readJob(id: string) {
  return transaction("readonly", store => {
    const request = store.get(id);
    return () => request.result as SavedJob | undefined;
  });
}

export function rememberJob(job: SavedJob) {
  return transaction("readwrite", store => {
    store.put(job);
    const keys = store.index("recent").getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result.slice(0, -limit)) store.delete(key);
    };
    return () => undefined;
  });
}

export async function clearJobs() {
  await transaction("readwrite", store => {
    store.clear();
    return () => undefined;
  });
  try { localStorage.removeItem("babs:recent:v1"); } catch { /* Legacy metadata only. */ }
}
