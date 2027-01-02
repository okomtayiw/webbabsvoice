import axios from "axios";
import type { Stem } from "./mixer";

export type RemoteTrack = {
  stem: string; filename: string; url: string; contentType: string; fileSize: number;
};
export type Transfer = {
  name: Stem; item?: RemoteTrack; loaded: number; total: number;
  error?: string; file?: File; ready?: boolean;
};

export function percent(loaded: number, total: number) {
  return total ? Math.min(100, Math.floor(100 * loaded / total)) : 0;
}

export async function pool<T>(queue: T[], signal: AbortSignal, work: (item: T) => Promise<void>) {
  let index = 0;
  async function worker() {
    while (index < queue.length && !signal.aborted) await work(queue[index++]);
  }
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
}

function delay(signal: AbortSignal, ms: number) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function download(row: Transfer, id: string, signal: AbortSignal, update: () => void) {
  const { item } = row;
  if (!item?.url || !item.filename || !item.contentType) throw new Error("Track tidak tersedia.");
  const url = new URL(item.url, location.origin);
  if (!url.pathname.startsWith("/api/v1/jobs/" + id + "/files/")) throw new Error("Alamat track tidak valid.");

  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    row.loaded = 0;
    update();
    let active = true;
    try {
      const response = await axios.get<Blob>(url.pathname + url.search, {
        signal, responseType: "blob", timeout: 120000,
        onDownloadProgress(event) {
          if (!active || signal.aborted) return;
          row.loaded = event.loaded;
          row.total = event.total || item.fileSize;
          update();
        },
      });
      const blob = response.data;
      const expected = Number(response.headers["content-length"]) || item.fileSize;
      if (!blob.size || (expected && blob.size !== expected)) throw new Error("Unduhan tidak lengkap.");
      row.loaded = row.total = blob.size;
      return new File([blob], item.filename, { type: item.contentType });
    } catch (error) {
      active = false;
      signal.throwIfAborted();
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 404) throw new Error("Hasil tidak ditemukan atau sudah kedaluwarsa.");
      if (status && status < 500 && status !== 408 && status !== 429) throw new Error("Track tidak tersedia.");
      if (attempt >= 2) {
        if (status && status >= 500) throw new Error("Server gagal mengirim track.");
        if (status === 408 || (axios.isAxiosError(error) && ["ECONNABORTED", "ETIMEDOUT"].includes(error.code ?? "")))
          throw new Error("Waktu unduh habis.");
        throw new Error("Unduhan terputus. Periksa koneksi.");
      }
      await delay(signal, 500 * (attempt + 1));
    } finally {
      active = false;
    }
  }
}
