import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pendingJob, savePending, waitForPoll, type PendingJob } from "./background";
import axios from "axios";
import { names, type Clip, type Mixer, type Stem } from "./mixer";
import { clearJobs, readJob, recentJobs, rememberJob } from "./recent";

type RemoteInput = { file: File } | { video: string } | PendingJob;
type Input = RemoteInput | { localId: string };
type Status = { status: string; stage?: string };
type Result = { tracks: { stem?: string; filename?: string; url: string }[] };
type Progress = { message: string; percent?: number; finished?: boolean };

const stages: Record<string, string> = {
  DOWNLOADING: "Mengambil audio YouTube", EXTRACTING: "Mengekstrak audio",
  PENDING: "Menunggu antrean", PROCESSING: "Memproses audio",
  PREPROCESSING: "Menyiapkan audio", SEPARATING: "Memisahkan instrumen",
  FINALIZING: "Menyiapkan hasil",
};

function videoLink(value: string) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;

  const host = url.hostname.replace(/^www\./, '');
  const [path, code, ...rest] = url.pathname.split('/').slice(1);
  if (rest.some(Boolean)) return null;

  let id;
  if (host === 'youtu.be' && !code) id = path;
  if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
    if (path === 'watch' && !code) id = url.searchParams.get('v');
    if (['shorts', 'live', 'embed'].includes(path)) id = code;
  }
  return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube.com/watch?v=' + id : null;
}


async function submit(input: RemoteInput, signal: AbortSignal, report: (p: Progress) => void) {
  if ("id" in input) return input.id;
  const video = "video" in input;
  const url = video ? videoLink(input.video) : null;
  if (video && !url) throw new Error("Tempel tautan satu video YouTube yang valid.");
  const body = new FormData();
  if (!video) {
    if (!/\.(mp3|mp4|wav|flac|m4a|ogg|aac|webm)$/i.test(input.file.name)) {
      throw new Error("Format file tidak didukung.");
    }
    body.append("file", input.file);
  }
  report({ message: video ? "Mengirim tautan YouTube…" : "Mengunggah audio…" });
  const response = await axios.post<{ jobId: string }>(
    "/api/v1/audio/separate" + (video ? "-youtube" : ""),
    video ? { url } : body,
    {
      signal,
      onUploadProgress: video ? undefined : event => {
        if (signal.aborted || !event.total) return;
        const percent = Math.floor(100 * event.loaded / event.total);
        report(percent === 100 ? { message: "Menunggu konfirmasi…" }
          : { message: "Mengunggah audio · " + percent + "%", percent });
      },
    },
  );
  const id = response.data?.jobId;
  if (response.status !== 202 || !/^[\w-]+$/.test(id || "")) {
    throw new Error("ID proses tidak tersedia.");
  }
  return id;
}

// Retry only reads. Repeating the upload could create a second separation job.
async function readRemote<T>(signal: AbortSignal, request: () => Promise<T>) {
  for (let failures = 0; ; failures++) {
    signal.throwIfAborted();
    try {
      return await request();
    } catch (error) {
      signal.throwIfAborted();
      if (!axios.isAxiosError(error) || (error.response && error.response.status < 500)) throw error;
      if (failures >= 3 && !document.hidden && navigator.onLine) throw error;
      await waitForPoll(signal, Math.min(30000, 3000 * (failures + 1)));
    }
  }
}

function describe(error: unknown) {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : "Gagal memuat audio.";
  switch (error.response?.status) {
    case 413: return "File terlalu besar.";
    case 404: return "Hasil tidak ditemukan atau sudah kedaluwarsa.";
    case 422: return "Periksa format audio atau tautan video.";
    default: return "Koneksi ke server gagal. Coba lagi.";
  }
}

export function useSeparation(mixer: Mixer) {
  const client = useQueryClient();
  const controller = useRef<AbortController | null>(null);
  const [progress, report] = useState<Progress>({ message: "" });
  const [retry, setRetry] = useState<PendingJob>();
  const history = useQuery({ queryKey: ["history"], queryFn: recentJobs, networkMode: "always", retry: false });
  useEffect(() => () => {
    controller.current?.abort();
    controller.current = null;
  }, []);

  const job = useMutation({
    retry: false,
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (input: Input) => {
      if (controller.current || mixer.store.getState().busy) return;
      const active = new AbortController();
      controller.current = active;
      const { signal } = active;
      mixer.pause();
      mixer.store.setState({ busy: true });
      setRetry(undefined);
      let id = "";
      const title = "file" in input ? input.file.name : "name" in input ? input.name : "YouTube";
      try {
        if ("localId" in input) {
          report({ message: "Membaca audio…" });
          const saved = await readJob(input.localId);
          if (!saved) {
            await client.invalidateQueries({ queryKey: ["history"] });
            throw new Error("Audio lokal tidak tersedia.");
          }
          const clips = new Map<Stem, Clip>();
          for (const name of names) {
            signal.throwIfAborted();
            const file = saved.files.get(name);
            if (!file) throw new Error("Audio lokal tidak tersedia.");
            clips.set(name, await mixer.decode(await file.arrayBuffer(), name + ".wav", file));
          }
          signal.throwIfAborted();
          mixer.install(clips, "Lima track siap diputar.");
          report({ message: "Audio dimuat dari perangkat ini.", finished: true });
          return;
        }
        id = await submit(input, signal, report);
        signal.throwIfAborted();
        savePending({ id, name: title });
        const endpoint = "/api/v1/jobs/" + id;
        report({ message: "Memeriksa status…" });
        while (true) {
          signal.throwIfAborted();
          const state = await readRemote(signal, () => client.fetchQuery({
            queryKey: ["status", id], staleTime: 0, retry: false, networkMode: "always",
            queryFn: async () => (await axios.get<Status>(endpoint, { signal })).data,
          }));
          if (state.status === "COMPLETED") break;
          if (!["PROCESSING", "PENDING"].includes(state.status)) {
            id = "";
            throw new Error("Pemisahan gagal. Coba sumber audio lain.");
          }
          report({ message: stages[state.stage ?? ""] ?? stages[state.status] });
          await waitForPoll(signal);
        }

        const result = await readRemote(signal, () => client.fetchQuery({
          queryKey: ["result", id], retry: false, networkMode: "always",
          queryFn: async () => (await axios.get<Result>(endpoint + "/result", { signal })).data,
        }));
        // Keep large buffers out of the query cache. Commit all five together.
        const clips = new Map<Stem, Clip>();
        const files = new Map<Stem, Blob>();
        for (const name of names) {
          const item = result.tracks.find(t => t.stem === name || t.filename === name + ".wav");
          if (!item?.url) throw new Error("Track tidak tersedia: " + name);
          const path = new URL(item.url, location.origin).pathname;
          if (!path.startsWith(endpoint + "/files/")) throw new Error("Alamat track tidak valid.");
          report({ message: "Memuat " + name + "…", percent: 100 * clips.size / names.length });
          const response = await readRemote(signal, () =>
            axios.get<ArrayBuffer>(path, { signal, responseType: "arraybuffer" }));
          signal.throwIfAborted();
          // decodeAudioData detaches the input buffer, so preserve the original first.
          const file = new Blob([response.data], { type: "audio/wav" });
          files.set(name, file);
          clips.set(name, await mixer.decode(response.data, name + ".wav", file));
          signal.throwIfAborted();
        }
        mixer.install(clips, "Lima track siap diputar.");
        try {
          await rememberJob({ id, name: title, date: Date.now(), files });
          await client.invalidateQueries({ queryKey: ["history"] });
        } catch {
          report({ message: "Audio siap diputar, tetapi gagal disimpan. Periksa ruang dan izin penyimpanan browser.", finished: true });
          return;
        }
        report({ message: "Selesai · Unduh masing-masing track di bawah", percent: 100, finished: true });
      } catch (error) {
        if (controller.current !== active) return;
        report({ message: signal.aborted ? "Pemantauan dihentikan." : describe(error), finished: true });
        if (id) setRetry({ id, name: title });
      } finally {
        if (controller.current === active) {
          if (!("localId" in input)) savePending();
          controller.current = null;
          mixer.store.setState({ busy: false });
        }
      }
    },
  });

  const run = job.mutate;
  useEffect(() => {
    const saved = pendingJob();
    if (!saved) return;
    const timer = window.setTimeout(() => run(saved), 0);
    return () => clearTimeout(timer);
  }, [run]);

  return {
    progress, retry, run, pending: job.isPending,
    cancel: () => { savePending(); controller.current?.abort(); },
    jobs: history.data ?? [],
    historyError: history.isError,
    async clear() {
      try {
        await clearJobs();
        client.setQueryData(["history"], []);
      } catch { report({ message: "Penyimpanan lokal diblokir.", finished: true }); }
    },
  };
}
