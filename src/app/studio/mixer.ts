import { createStore } from "zustand/vanilla";
import { renderMix } from "./export";

export const colors = {
  vocals: "#a78bfa", drums: "#fb923c", bass: "#60a5fa", guitar: "#4ade80", other: "#94a3b8",
};
export type Stem = keyof typeof colors;
export const names = Object.keys(colors) as Stem[];
type Settings = { volume: number; mute: boolean; solo: boolean };
export type Clip = { buffer: AudioBuffer; file: string; peaks: number[]; blob?: Blob };
export type Track = Settings & { name: Stem; clip?: Clip };

function initialTracks(): Track[] {
  return names.map(name => ({ name, volume: 1, mute: false, solo: false }));
}

export function muted(track: Track, tracks: Track[]) {
  return track.mute || (!track.solo && tracks.some(t => t.solo && t.clip));
}

export function time(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

function peaks(buffer: AudioBuffer) {
  const samples = buffer.getChannelData(0);
  const width = samples.length / 350;
  const stride = Math.max(1, Math.floor(width / 150));
  return Array.from({ length: 350 }, (_, i) => {
    let peak = 0;
    for (let j = Math.floor(i * width); j < Math.floor((i + 1) * width); j += stride) {
      peak = Math.max(peak, Math.abs(samples[j]));
    }
    return peak;
  });
}

// One mixer per studio. React subscribes to snapshots, never to audio nodes.
export function createMixer() {
  const store = createStore(() => ({
    song: 0, tracks: initialTracks(), duration: 0, position: 0, speed: 1, master: 0.75,
    playing: false, repeat: false, busy: false, exporting: false,
    a: null as number | null, b: null as number | null,
    message: "Pilih file, tempel tautan YouTube, atau impor stem.",
  }));
  const { getState: get, setState: set } = store;
  let context: AudioContext | undefined;
  let frame = 0;
  let generation = 0;
  let start = 0;
  let offset = 0;
  const nodes = new Map<Stem, { source: AudioBufferSourceNode; gain: GainNode }>();

  function audio() {
    return context ??= new AudioContext();
  }

  async function decode(data: ArrayBuffer, file: string, blob?: Blob): Promise<Clip> {
    const buffer = await audio().decodeAudioData(data);
    return { buffer, file, blob, peaks: peaks(buffer) };
  }

  function position() {
    const state = get();
    if (!state.playing || !context) return state.position;
    const current = offset + Math.max(0, context.currentTime - start) * state.speed;
    if (state.a !== null && state.b !== null) {
      return state.a + (current - state.a) % (state.b - state.a);
    }
    return state.repeat ? current % state.duration : Math.min(state.duration, current);
  }

  function pause() {
    generation++;
    cancelAnimationFrame(frame);
    set({ position: position(), playing: false });
    for (const { source, gain } of nodes.values()) {
      source.stop();
      source.disconnect();
      gain.disconnect();
    }
    nodes.clear();
  }

  function tick() {
    const seconds = position();
    if (seconds >= get().duration) return pause();
    set({ position: seconds });
    frame = requestAnimationFrame(tick);
  }

  function volume(track: Track) {
    return muted(track, get().tracks) ? 0 : track.volume * get().master;
  }

  async function play() {
    if (get().playing || get().busy || !get().duration) return;
    const token = ++generation;
    try {
      const ctx = audio();
      await ctx.resume();
      if (token !== generation) return;
      const { tracks, duration, repeat, speed, position } = get();
      const a = repeat ? 0 : get().a;
      const b = repeat ? duration : get().b;
      offset = position >= duration ? 0 : position;
      if (a !== null && b !== null && (offset < a || offset >= b)) offset = a;

      for (const track of tracks) {
        if (!track.clip) continue;
        let buffer = track.clip.buffer;
        if ((b !== null ? a ?? 0 : offset) >= buffer.duration) continue;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        if (a !== null && b !== null) {
          // Pad short stems so all sources loop at the same sample boundary.
          if (buffer.duration < b) {
            const padded = ctx.createBuffer(buffer.numberOfChannels, Math.ceil(b * buffer.sampleRate), buffer.sampleRate);
            for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
              padded.copyToChannel(buffer.getChannelData(ch), ch);
            }
            buffer = padded;
          }
          source.loop = true;
          source.loopStart = a;
          source.loopEnd = b;
        }
        source.buffer = buffer;
        source.playbackRate.value = speed;
        gain.gain.value = volume(track);
        source.connect(gain).connect(ctx.destination);
        nodes.set(track.name, { source, gain });
      }
      start = ctx.currentTime + 0.05;
      for (const { source } of nodes.values()) source.start(start, offset);
      set({ playing: true });
      tick();
    } catch {
      if (token !== generation) return;
      pause();
      set({ message: "Audio tidak dapat diputar." });
    }
  }

  function restart(change: Partial<ReturnType<typeof get>>) {
    const resume = get().playing;
    pause();
    set(change);
    if (resume) void play();
  }

  function seek(seconds: number) {
    const { a, b, duration } = get();
    const min = b !== null ? a ?? 0 : 0;
    restart({ position: Math.max(min, Math.min(seconds, b === null ? duration : b - 0.001)) });
  }

  function markB() {
    const a = get().a;
    const b = position();
    if (a === null || b - a < 0.1) {
      set({ message: "Pilih titik B minimal 0,1 detik setelah A." });
      return;
    }
    restart({ b, position: a, message: "Loop A–B aktif." });
  }

  function mix(master: number, tracks = get().tracks) {
    set({ master, tracks });
    for (const track of tracks) {
      const node = nodes.get(track.name);
      if (node) node.gain.gain.setTargetAtTime(volume(track), node.gain.context.currentTime, 0.008);
    }
  }

  function install(clips: Map<Stem, Clip>, message: string) {
    const tracks = get().tracks.map(t => ({ ...t, clip: clips.get(t.name) ?? t.clip }));
    const duration = Math.max(...tracks.map(t => t.clip?.buffer.duration ?? 0));
    set({ tracks, duration, a: null, b: null, position: 0, message });
  }

  async function importFiles(files: File[], target?: Stem) {
    if (get().busy || !files.length) return;
    pause();
    set({ busy: true, message: "Membaca audio…" });
    const clips = new Map<Stem, Clip>();
    const failed: string[] = [];
    const token = generation;
    try {
      for (const file of files) {
        const name = target ?? names.find(n => n === file.name.toLowerCase().replace(/\.[^.]+$/, ""));
        if (!name) { failed.push(file.name); continue; }
        try {
          const data = await file.arrayBuffer();
          if (token !== generation) return;
          clips.set(name, await decode(data, file.name));
        } catch { failed.push(file.name); }
      }
      const message = failed.length ? "Gagal memuat: " + failed.join(", ") + ". Coba impor per track."
        : clips.size + " track siap diputar.";
      if (clips.size) install(clips, message);
      else set({ message });
    } finally { set({ busy: false }); }
  }

  async function exportMix() {
    const { tracks, master, speed, a, b, duration } = get();
    const stems = tracks.flatMap(t => t.clip && volume(t) > 0
      ? [{ buffer: t.clip.buffer, volume: t.volume }] : []);
    const from = b === null ? 0 : a ?? 0;
    if (!stems.some(t => t.buffer.duration > from)) {
      set({ message: "Aktifkan setidaknya satu track dan naikkan volumenya." });
      return;
    }
    set({ exporting: true });
    try {
      return await renderMix(stems, master, speed, from, b ?? duration);
    } catch {
      set({ message: "Ekspor gagal. Coba bagian A–B yang lebih pendek." });
    } finally { set({ exporting: false }); }
  }

  return {
    store, decode, install,
    resetSong() {
      pause();
      set({ song: get().song + 1, tracks: initialTracks(), duration: 0, position: 0, a: null, b: null, message: "" });
    }, importFiles, pause, play, seek, markB, exportMix,
    stop() { pause(); set({ position: 0 }); },
    toggleRepeat() {
      const repeat = !get().repeat;
      restart({ repeat, a: null, b: null, message: repeat ? "Ulangi lagu aktif." : "Loop dinonaktifkan." });
    },
    markA() { restart({ repeat: false, a: position(), b: null, message: "Tentukan titik B." }); },
    resetLoop() { restart({ a: null, b: null, message: "Loop dinonaktifkan." }); },
    speed(speed: number) { restart({ speed }); },
    master(value: number) { mix(value); },
    adjust(name: Stem, values: Partial<Settings>) {
      mix(get().master, get().tracks.map(t => t.name === name ? { ...t, ...values } : t));
    },
    resumeAudio() {
      if (get().playing && context && context.state !== "running") {
        void context.resume().catch(() => pause());
      }
    },
    dispose() { pause(); void context?.close(); context = undefined; },
  };
}

export type Mixer = ReturnType<typeof createMixer>;
