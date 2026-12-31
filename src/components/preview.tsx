"use client";
import { useLanguage } from "@/app/language";

import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";

// A short original synth loop, generated locally on demand.
function scheduleDemo(audio: AudioContext) {
  const notes = [220, 330, 440, 523.25, 196, 293.66, 392, 493.88];
  for (let i = 0; i < 24; i++) {
    const start = audio.currentTime + i * 0.2;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.type = i % 4 ? "sine" : "triangle";
    tone.frequency.value = notes[i % 8] * (i % 4 ? 1 : 0.5);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.75);
  }
}

export default function Preview() {
  const t = useLanguage();
  const audio = useRef<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => { void audio.current?.close(); }, []);

  function toggle() {
    if (audio.current) {
      void audio.current.close();
      audio.current = null;
      setPlaying(false);
      return;
    }
    const context = new AudioContext();
    audio.current = context;
    scheduleDemo(context);
    setPlaying(true);
    setTimeout(() => {
      if (audio.current === context) {
        void context.close();
        audio.current = null;
        setPlaying(false);
      }
    }, 5400);
  }

  return (
    <div className={playing ? "preview sounding" : "preview"}>
      <svg viewBox="-300 -275 600 550" aria-hidden="true">
        <defs>
          <linearGradient id="tone" x1="0%" y1="0%" x2="95%" y2="80%">
            <stop stopColor="#e5ff95" />
            <stop offset=".52" stopColor="#adff53" />
            <stop offset="1" stopColor="#29bf8c" />
          </linearGradient>
        </defs>
        <g stroke="url(#tone)" strokeWidth="1.25" fill="none">
          {Array.from({ length: 120 }, (_, i) => {
            const phase = i * Math.PI / 60;
            return <ellipse key={i} rx={216 + Math.round(46 * Math.sin(phase * 3))}
              ry={125 + Math.round(26 * Math.cos(phase * 2))}
              transform={`rotate(${i * 3}) translate(${Math.round(23 * Math.sin(phase))} 0)`} />;
          })}
        </g>
      </svg>
      <button onClick={toggle} aria-label={playing ? t("Hentikan demo", "Stop demo") : t("Putar demo", "Play demo")}>
        {playing ? <Square /> : <Play />}
      </button>
      <span>{playing ? t("Hentikan", "Stop") : t("Putar demo", "Play demo")}</span>
    </div>
  );
}
