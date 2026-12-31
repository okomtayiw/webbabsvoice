"use client";
import { useLanguage } from "@/app/language";
import { useMemo } from "react";
import { useStore } from "zustand";
import type { Mixer, Track } from "./mixer";

type Props = { track: Track; mixer: Mixer; silent: boolean };

export function Waveform({ track, mixer, silent }: Props) {
  const t = useLanguage();
  const { duration, position, a, b } = useStore(mixer.store);
  const { clip } = track;
  const width = clip && duration ? 1000 * clip.buffer.duration / duration : 0;
  const cursor = duration ? 1000 * position / duration : 0;
  const path = useMemo(() => clip?.peaks.map((peak, i) => {
    const amplitude = Math.max(0.7, peak * 22);
    return `M${i * width / clip.peaks.length} ${24 - amplitude}v${2 * amplitude}`;
  }).join(" "), [clip, width]);

  return (
    <svg className="wave" viewBox="0 0 1000 48" preserveAspectRatio="none"
      aria-label={`${t("Gelombang", "Waveform")} ${track.name}`} role="img"
      onClick={event => {
        const rect = event.currentTarget.getBoundingClientRect();
        if (duration) mixer.seek(duration * (event.clientX - rect.left) / rect.width);
      }}>
      <defs>
        <clipPath id={track.name + "-played"}><rect width={cursor} height="48" /></clipPath>
      </defs>
      <path d="M0 24H1000" stroke="#303640" />
      {a !== null && duration > 0 && <rect x={1000 * a / duration}
        width={1000 * ((b ?? duration) - a) / duration} height="48" fill="#bcff7826" />}
      <g opacity={silent ? 0.2 : 1} stroke="var(--accent)" strokeWidth="2">
        <path d={path} opacity=".5" />
        <path d={path} clipPath={`url(#${track.name}-played)`} />
      </g>
      {clip && <rect x={cursor} width="2" height="48" fill="white" />}
    </svg>
  );
}
