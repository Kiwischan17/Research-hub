// Browser-side IndexedDB store for persisting uploaded PDFs/files across page reloads in preview mode.

const DB_NAME = "ros-local-files-v1";
const STORE_NAME = "files";

export interface StoredLocalFile {
  id: string;
  name: string;
  size: number;
  type: string;
  blob: Blob;
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB không khả dụng trên trình duyệt này."));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Không mở được IndexedDB."));
  });
}

export async function saveLocalFile(id: string, file: File): Promise<StoredLocalFile> {
  const db = await openDb();
  const record: StoredLocalFile = {
    id,
    name: file.name,
    size: file.size,
    type: file.type || "application/pdf",
    blob: file,
    updatedAt: new Date().toISOString(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error ?? new Error("Không lưu được tệp vào IndexedDB."));
  });
}

export async function loadLocalFile(id: string): Promise<StoredLocalFile | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredLocalFile | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Không đọc được tệp từ IndexedDB."));
    });
  } catch {
    return null;
  }
}
