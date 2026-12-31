"use client";
import { useLanguage } from "@/app/language";
import type { CSSProperties } from "react";
import { AudioLines, Drum, Guitar, Mic, Music, Upload } from "lucide-react";
import { useStore } from "zustand";
import { colors, muted, type Mixer } from "./mixer";
import { Waveform } from "./waveform";

const icons = { vocals: Mic, drums: Drum, bass: AudioLines, guitar: Guitar, other: Music };

export function Tracks({ mixer }: { mixer: Mixer }) {
  const t = useLanguage();
  const tracks = useStore(mixer.store, s => s.tracks);
  const busy = useStore(mixer.store, s => s.busy);
  return (
    <div id="tracks">
      {tracks.map(track => {
        const { name, volume, mute, solo } = track;
        const Icon = icons[name];
        return (
          <div key={name} className="track" id={name}
            style={{ "--accent": colors[name] } as CSSProperties}>
            <Icon />
            <strong title={track.clip?.file}>{name}</strong>
            <button title="Mute" aria-label={`Mute ${name}`} aria-pressed={mute}
              className={mute ? "active" : ""} onClick={() => mixer.adjust(name, { mute: !mute })}>M</button>
            <button title="Solo" aria-label={`Solo ${name}`} aria-pressed={solo}
              className={solo ? "active" : ""} onClick={() => mixer.adjust(name, { solo: !solo })}>S</button>
            <input type="range" min="0" max="1" step="0.01" value={volume} aria-label={`Volume ${name}`}
              onChange={e => mixer.adjust(name, { volume: e.target.valueAsNumber })} />
            <Waveform track={track} mixer={mixer} silent={muted(track, tracks)} />
            <label className="button" title={t("Muat audio", "Load audio")}>
              <Upload />
              <input type="file" disabled={busy} accept="audio/*" aria-label={`${t("Muat", "Load")} ${name}`}
                onChange={event => {
                  void mixer.importFiles(Array.from(event.target.files ?? []), name);
                  event.target.value = "";
                }} />
            </label>
          </div>
        );
      })}
    </div>
  );
}
