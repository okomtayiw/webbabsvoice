"use client";
import { percent } from "./downloads";
import { translateStatus } from "./status";
import { useLanguage } from "@/app/language";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileAudio, Upload } from "lucide-react";
import { colors } from "./mixer";
import { useStore } from "zustand";
import type { Mixer } from "./mixer";
import { useSeparation } from "./use-separation";

function TrackDownload({ name, file, blob }: { name: keyof typeof colors; file: string; blob: Blob }) {
  const t = useLanguage();
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (link.current) link.current.href = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return (
    <a ref={link} download={file} aria-label={t("Unduh ", "Download ") + file}>
      <FileAudio color={colors[name]} aria-hidden />
      <span>{file}<br />{(blob.size / 1e6).toFixed(2)} MB</span>
      <Download aria-hidden />
    </a>
  );
}

export function UploadPanel({ mixer }: { mixer: Mixer }) {
  const t = useLanguage();
  const picker = useRef<HTMLInputElement>(null);
  const [video, setVideo] = useState(false);
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState("");
  const busy = useStore(mixer.store, s => s.busy);
  const tracks = useStore(mixer.store, s => s.tracks);
  const { rows, run, pending, cancel, retry, progress, jobs, historyError, clear } = useSeparation(mixer);

  const locked = busy && (!pending || !rows.length);

  return <>
    <form id="separation" onSubmit={event => {
      event.preventDefault();
      if (locked) return;
      if (video) run({ video: url });
      else if (file) run({ file });
    }}>
      <section id="drop" className={drag ? "hover" : ""}
        onDragOver={event => { event.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={event => {
          event.preventDefault();
          setDrag(false);
          if (!locked && event.dataTransfer.files[0]) {
            setVideo(false);
            setFile(event.dataTransfer.files[0]);
          }
        }}>
        <svg id="art" viewBox="0 0 940 220" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => (
            <path key={i} d={`M0 110 C140 110 160 ${300-i*6} 310 ${64+i*2}
              S490 ${i*8-140} 650 ${175-i*3} S810 20 940 110`} />
          ))}
        </svg>
        <div className="eyebrow">{t("PEMISAH AUDIO AI", "AI AUDIO SEPARATOR")}</div>
        <h1>{t("Pisahkan instrumen lagu", "Separate song instruments")}</h1>
        <p>{t("Hasilkan lima track untuk latihan atau remix.", "Get five tracks for practice or remixing.")}</p>
        <div className="sources" role="group" aria-label={t("Sumber audio", "Audio source")}>
          <button type="button" id="fileMode" aria-pressed={!video} onClick={() => setVideo(false)} disabled={locked}>{t("File audio", "Audio file")}</button>
          <button type="button" id="videoMode" aria-pressed={video} onClick={() => setVideo(true)} disabled={locked}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="1" y="5" width="22" height="14" rx="4" fill="#ff3544" stroke="none"/>
              <path d="M10 9v6l5-3z" stroke="none" fill="white"/>
            </svg>YouTube
          </button>
        </div>
        <fieldset id="filePanel" hidden={video} disabled={video || locked}>
        <div className="actions">
          <input hidden ref={picker} id="song" onChange={event => {
            if (event.target.files?.[0]) setFile(event.target.files[0]);
            event.target.value = "";
          }} type="file" accept=".mp3,.mp4,.wav,.flac,.m4a,.ogg,.aac,.webm" />
          <button id="choose" onClick={() => picker.current?.click()} type="button" className="primary">
            <Upload />{t("Pilih audio", "Choose audio")}
          </button>
          <span id="filename">{file?.name ?? t("atau seret file ke sini", "or drop a file here")}</span>
          <button id="submitSong" hidden={!file} disabled={!file}>{t("Pisahkan audio", "Separate audio")}</button>
        </div>
        <small>MP3, WAV, FLAC, M4A, AAC, OGG, MP4, WEBM · {t("Maks. 100 MB", "Max. 100 MB")}</small>
        </fieldset>
        <fieldset id="videoPanel" hidden={!video} disabled={!video || locked}>
          <div className="actions">
            <input id="videoUrl" value={url} onChange={event => setUrl(event.target.value)} type="url" required maxLength={2048} autoComplete="off"
              aria-label={t("Tautan video YouTube", "YouTube video link")} placeholder={t("Tempel tautan video YouTube", "Paste a YouTube video link")} />
            <button className="primary" type="submit">{t("Pisahkan audio", "Separate audio")}</button>
          </div>
          <small>{t("Gunakan satu video yang boleh kamu proses. Playlist tidak didukung.", "Use one video you have permission to process. Playlists are unsupported.")}</small>
        </fieldset>
      </section>
      <div className="feedback">
        <span id="progress" role="status">{translateStatus(progress.message, t)}</span>
        {progress.message && (!progress.finished || progress.percent != null) &&
          <progress max="100" id="meter" value={progress.percent} aria-label={t("Progres audio", "Audio progress")} />}
        {rows.length > 0 && <div className="transfers">
          {rows.map(row => <div key={row.name}>
            <span style={{ color: colors[row.name] }}>{row.name}</span>
            <span>{percent(row.loaded, row.total)}% · {(row.total / 1e6).toFixed(2)} MB</span>
            <progress max={row.total || 1} value={row.loaded} aria-label={row.name} />
            {row.error && <>
              <span>{translateStatus(row.error, t)}</span>
              <button type="button" disabled={busy} onClick={() => run({ retryTrack: row.name })}>
                {t("Coba lagi", "Retry")} · {row.name}
              </button>
            </>}
          </div>)}
        </div>}
        {pending && <button id="cancel" type="button" onClick={cancel}>{t("Berhenti memantau", "Stop monitoring")}</button>}
        {retry && <button id="resume" type="button" disabled={busy} onClick={() => run(retry)}>{t("Cek kembali", "Check again")}</button>}
        {!busy && tracks.some(track => track.clip?.blob) && (
          <details className="downloads">
            <summary className="button primary">
              <Download aria-hidden /> {t("Unduh track", "Download tracks")} <ChevronDown aria-hidden />
            </summary>
            <p>{tracks.some(track => track.clip?.blob?.type === "audio/wav") ? t("File asli dari riwayat.", "Original files from history.") : t("Pilih file MP3 320 kbps asli hasil pemisahan. Pengaturan mixer tidak mengubah file ini.", "Choose an original 320 kbps MP3 stem. Mixer settings do not affect these files.")}</p>
            <div id="results">
              {tracks.map(({ name, clip }) => clip?.blob && (
                <TrackDownload key={name} name={name} file={clip.file} blob={clip.blob} />
              ))}
            </div>
          </details>
        )}
      </div>
    </form>

    <details className="recent">
      <summary>{t("Riwayat di perangkat ini", "History on this device")}</summary>
      <p>{t("Hingga 10 hasil disimpan di browser ini. Menghapus data situs juga menghapus audio.", "Up to 10 results are saved in this browser. Clearing site data also deletes the audio.")}</p>
      <div id="historyList">
        {historyError ? t("Riwayat lokal tidak dapat dibuka.", "Cannot open local history.") : jobs.length === 0 && t("Belum ada proses tersimpan.", "No saved jobs yet.")}
        {jobs.map(job => (
          <button key={job.id} disabled={locked} onClick={() => run({ localId: job.id })}>
            {job.name} · {new Date(job.date).toLocaleString(t("id-ID", "en-US"))}
          </button>
        ))}
      </div>
      <button id="clearJobs" disabled={busy} hidden={!jobs.length} onClick={clear} type="button">{t("Hapus riwayat lokal", "Clear local history")}</button>
    </details>
  </>;
}
