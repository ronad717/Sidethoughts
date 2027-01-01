// Journals and time capsules, kept only in this browser. Not used by any screen yet.
// Clearing browser data or losing the device deletes them, so offer the export.

export type LocalStore = "entries" | "answers" | "capsules";
const STORES: Record<LocalStore, string> = { entries: "entry_date", answers: "prompt_index", capsules: "id" };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("sidethoughts-journal", 1);
    request.onupgradeneeded = () => {
      for (const [name, keyPath] of Object.entries(STORES)) request.result.createObjectStore(name, { keyPath });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Runs one transaction and resolves only once it has been saved.
async function run<T>(stores: LocalStore[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void) {
  const db = await open();
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => {
      db.close();
      resolve(request ? request.result : undefined);
    };
    tx.onabort = tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export const saveLocal = (store: LocalStore, item: object) =>
  run([store], "readwrite", (tx) => { tx.objectStore(store).put(item); });

export const listLocal = async <T>(store: LocalStore) =>
  ((await run([store], "readonly", (tx) => tx.objectStore(store).getAll())) ?? []) as T[];

export const deleteLocal = (store: LocalStore, key: IDBValidKey) =>
  run([store], "readwrite", (tx) => { tx.objectStore(store).delete(key); });

// A capsule unlocks when the visitor returns after its time.
export const isUnlocked = (capsule: { deliver_at: string }) => Date.parse(capsule.deliver_at) <= Date.now();

export async function exportJournal() {
  const [entries, answers, capsules] = await Promise.all([listLocal("entries"), listLocal("answers"), listLocal("capsules")]);
  return JSON.stringify({ app: "sidethoughts", version: 1, entries, answers, capsules });
}

// Adds what is missing and never overwrites something already on this device.
export async function importJournal(json: string) {
  const data = JSON.parse(json);
  if (data?.app !== "sidethoughts" || data.version !== 1) throw new Error("This is not a SideThoughts backup");
  let added = 0;
  for (const [store, keyPath] of Object.entries(STORES) as [LocalStore, string][]) {
    const existing = new Set((await listLocal<Record<string, unknown>>(store)).map((item) => item[keyPath]));
    for (const item of Array.isArray(data[store]) ? data[store] : []) {
      if (item?.[keyPath] === undefined || existing.has(item[keyPath])) continue;
      await saveLocal(store, item);
      added += 1;
    }
  }
  return added;
}
