import { download, percent, pool, type RemoteTrack, type Transfer } from "./downloads";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pendingJob, savePending, waitForPoll, type PendingJob } from "./background";
import axios from "axios";
import { names, type Clip, type Mixer, type Stem } from "./mixer";
import { clearJobs, readJob, recentJobs, rememberJob } from "./recent";

type RemoteInput = { file: File } | { video: string } | PendingJob;
type Batch = { id: string; title: string; rows: Transfer[] };
type Input = RemoteInput | { localId: string } | { retryTrack: Stem };
type Status = { status: string; stage?: string };
type Result = { tracks: RemoteTrack[] };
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
      if (failures >= 2) throw error;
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
  const batch = useRef<Batch | null>(null);
  const [rows, setRows] = useState<Transfer[]>([]);
  const [progress, setProgress] = useState<Progress>({ message: "" });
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
      if (!controller.current && mixer.store.getState().busy) return;
      controller.current?.abort();
      const active = new AbortController();
      controller.current = active;
      const { signal } = active;
      const report = (value: Progress) => {
        if (!signal.aborted) setProgress(value);
      };
      if ("retryTrack" in input) mixer.pause();
      else {
        batch.current = null;
        setRows([]);
        savePending();
        mixer.resetSong();
      }
      mixer.store.setState({ busy: true });
      setRetry(undefined);
      let id = "";
      const title = "file" in input ? input.file.name : "name" in input ? input.name : "YouTube";
      try {
        async function load(current: Batch, queue: Transfer[]) {
          const { rows, id, title } = current;
          const clips = new Map<Stem, Clip>();
          function update() {
            if (signal.aborted) return;
            setRows(rows.map(row => ({ ...row })));
            const loaded = rows.reduce((sum, row) => sum + row.loaded, 0);
            const total = rows.reduce((sum, row) => sum + row.total, 0);
            const done = rows.filter(row => row.file).length;
            const value = percent(loaded, total);
            report({ message: done === rows.length ? "Menyiapkan waveform…"
              : "Mengunduh track (" + done + "/" + rows.length + ") — " + value + "%", percent: value });
          }
          await pool(queue, signal, async row => {
            row.error = undefined;
            try {
              row.file ??= await download(row, id, signal, update);
              signal.throwIfAborted();
              update();
              const data = await row.file.arrayBuffer();
              signal.throwIfAborted();
              const clip = await mixer.decode(data, row.file.name, row.file);
              signal.throwIfAborted();
              clips.set(row.name, clip);
              row.ready = true;
            } catch (error) {
              if (signal.aborted) return;
              row.error = row.file ? "Audio tidak dapat diputar." : describe(error);
            }
            update();
          });
          signal.throwIfAborted();
          const complete = rows.every(row => row.ready);
          const message = complete ? "Audio siap diputar." : "Beberapa track gagal dimuat.";
          mixer.install(clips, message);
          report({ message, finished: true, percent: complete ? 100 : undefined });
          if (!complete) return;
          const files = new Map<Stem, Blob>();
          for (const row of rows) if (row.file) files.set(row.name, row.file);
          batch.current = null;
          setRows([]);
          try {
            await rememberJob({ id, name: title, date: Date.now(), files });
            await client.invalidateQueries({ queryKey: ["history"] });
          } catch {
            report({ message: "Audio siap diputar, tetapi gagal disimpan.", finished: true });
          }
        }
        if ("retryTrack" in input) {
          const current = batch.current;
          const failed = current?.rows.find(row => row.name === input.retryTrack && row.error);
          if (current && failed) await load(current, [failed]);
          return;
        }
        if ("localId" in input) {
          report({ message: "Membaca audio…" });
          const saved = await readJob(input.localId);
          signal.throwIfAborted();
          if (!saved) {
            await client.invalidateQueries({ queryKey: ["history"] });
            throw new Error("Audio lokal tidak tersedia.");
          }
          const clips = new Map<Stem, Clip>();
          for (const name of names) {
            signal.throwIfAborted();
            const file = saved.files.get(name);
            if (!file) throw new Error("Audio lokal tidak tersedia.");
            clips.set(name, await mixer.decode(await file.arrayBuffer(), file instanceof File ? file.name : name + (file.type === "audio/mpeg" ? ".mp3" : ".wav"), file));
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
            queryFn: async () => (await axios.get<Status>(endpoint, { signal, timeout: 30000 })).data,
          }));
          signal.throwIfAborted();
          if (state.status === "COMPLETED") break;
          if (!["PROCESSING", "PENDING"].includes(state.status)) {
            id = "";
            throw new Error("Pemisahan gagal. Coba sumber audio lain.");
          }
          report({ message: stages[state.stage ?? ""] ?? stages[state.status] });
          await waitForPoll(signal);
        }

        report({ message: "Menyiapkan audio" });
        const result = await readRemote(signal, () => client.fetchQuery({
          queryKey: ["result", id], retry: false, networkMode: "always",
          queryFn: async () => (await axios.get<Result>(endpoint + "/result", { signal, timeout: 30000 })).data,
        }));
        signal.throwIfAborted();
        const rows = names.map(name => {
          const item = result.tracks.find(track => track.stem === name);
          return { name, item, loaded: 0, total: item?.fileSize || 0 };
        });
        batch.current = { id, title, rows };
        await load(batch.current, rows);
      } catch (error) {
        if (controller.current !== active) return;
        setProgress({ message: signal.aborted ? "Pemantauan dihentikan." : describe(error), finished: true });
        if (signal.aborted && batch.current) {
          if ("retryTrack" in input) {
            const row = batch.current.rows.find(row => row.name === input.retryTrack);
            if (row) row.error = "Pemantauan dihentikan.";
            setRows(batch.current.rows.map(row => ({ ...row })));
          } else {
            batch.current = null;
            setRows([]);
          }
        }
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
    rows, progress, retry, run, pending: job.isPending,
    cancel: () => { savePending(); controller.current?.abort(); },
    jobs: history.data ?? [],
    historyError: history.isError,
    async clear() {
      try {
        await clearJobs();
        client.setQueryData(["history"], []);
      } catch { setProgress({ message: "Penyimpanan lokal diblokir.", finished: true }); }
    },
  };
}
