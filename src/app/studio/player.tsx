"use client";
import { translateStatus } from "./status";
import { useLanguage } from "@/app/language";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { time, type Mixer } from "./mixer";
import { Tracks } from "./tracks";

function ExportButton({ mixer }: { mixer: Mixer }) {
  const t = useLanguage();
  const disabled = useStore(mixer.store, s => !s.duration || s.busy || s.exporting);
  const exporting = useStore(mixer.store, s => s.exporting);
  const loop = useStore(mixer.store, s => s.b !== null);
  const [download, setDownload] = useState<Blob>();
  const anchor = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!download || !anchor.current) return;
    const url = URL.createObjectURL(download);
    anchor.current.href = url;
    anchor.current.click();
    return () => URL.revokeObjectURL(url);
  }, [download]);

  return <>
    <button id="exportMix" disabled={disabled} onClick={async () => setDownload(await mixer.exportMix())}>
      {exporting ? t("Mengekspor…", "Exporting…") : loop ? t("Ekspor loop WAV", "Export loop as WAV") : t("Ekspor mix WAV", "Export mix as WAV")}
    </button>
    <a hidden ref={anchor} download="babs-mix.wav">{t("Unduh WAV", "Download WAV")}</a>
  </>;
}

function transportLabel(mark: string, label: string, seconds: number | null) {
  return seconds === null ? mark + " " + label : label + " · " + time(seconds) + "." + Math.floor(seconds * 10) % 10;
}

function Transport({ mixer }: { mixer: Mixer }) {
  const t = useLanguage();
  const { song, playing, repeat, duration, position, busy, a, b } = useStore(mixer.store);
  const disabled = !duration || busy;
  return <>
    <div className="transport">
      <button id="play" className="primary" disabled={disabled} onClick={playing ? mixer.pause : mixer.play}>
        {playing ? t("Ⅱ Jeda", "Ⅱ Pause") : t("▶ Putar", "▶ Play")}
      </button>
      <button id="stop" disabled={disabled} title={t("Hentikan", "Stop")} aria-label={t("Hentikan", "Stop")} onClick={mixer.stop}>■</button>
      <span id="time">{time(position)}</span>
      <input id="seek" type="range" min="0" max={duration} step=".01" value={position} disabled={disabled}
        aria-label={t("Posisi", "Position")} onChange={e => mixer.seek(e.target.valueAsNumber)} />
      <span id="duration">{time(duration)}</span>
    </div>
    <div className="practice">
      <button disabled={disabled} aria-pressed={repeat} className={repeat ? "active" : ""}
        onClick={mixer.toggleRepeat}>{t("↻ Ulangi lagu", "↻ Repeat song")}</button>
      <button id="back" disabled={disabled} onClick={() => mixer.seek(position - 5)}>{t("−5 dtk", "−5 sec")}</button>
      <button id="forward" disabled={disabled} onClick={() => mixer.seek(position + 5)}>{t("+5 dtk", "+5 sec")}</button>
      <button id="markA" disabled={disabled} className={a === null ? "" : "active"}
        onClick={mixer.markA}>{transportLabel(t("Tandai", "Mark"), "A", a)}</button>
      <button id="markB" disabled={disabled || a === null} className={b === null ? "" : "active"}
        onClick={mixer.markB}>{transportLabel(t("Tandai", "Mark"), "B", b)}</button>
      <button id="resetLoop" disabled={disabled || a === null} onClick={mixer.resetLoop}>{t("Hapus loop", "Clear loop")}</button>
      <ExportButton key={song} mixer={mixer} />
    </div>
  </>;
}

export function Player({ mixer }: { mixer: Mixer }) {
  const t = useLanguage();
  const speed = useStore(mixer.store, s => s.speed);
  const master = useStore(mixer.store, s => s.master);
  const message = useStore(mixer.store, s => s.message);
  const busy = useStore(mixer.store, s => s.busy);
  return <>
    <div className="heading">
      <h2>Stem mixer</h2>
      <span id="status" role="status">{translateStatus(message, t)}</span>
    </div>
    <section className="mixer">
      <Transport mixer={mixer} />
      <Tracks mixer={mixer} />
      <div className="controls">
        <label title={t("Kecepatan juga mengubah nada", "Speed also changes pitch")}>{t("Kecepatan", "Speed")}
          <input type="range" id="rate" min=".5" max="1.5" step=".05" disabled={busy}
            value={speed} onChange={e => mixer.speed(e.target.valueAsNumber)} />
          <span id="rateLabel">{speed.toFixed(2)}×</span>
        </label>
        <label>{t("Volume utama", "Master volume")}
          <input type="range" id="master" min="0" max="1" step=".01"
            value={master} onChange={e => mixer.master(e.target.valueAsNumber)} />
          <span id="masterLabel">{Math.round(master * 100)}%</span>
        </label>
      </div>
    </section>
  </>;
}
