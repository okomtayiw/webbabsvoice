type Stem = { buffer: AudioBuffer; volume: number };

// Render a snapshot so changes during export do not affect the file.
export async function renderMix(stems: Stem[], master: number, rate: number, start: number, end: number) {
  const sampleRate = 44100;
  const frames = Math.ceil((end - start) * sampleRate / rate);
  const offline = new OfflineAudioContext(2, frames, sampleRate);
  for (const { buffer, volume } of stems) {
    if (buffer.duration <= start) continue;
    const source = offline.createBufferSource();
    const gain = offline.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume * master;
    source.connect(gain).connect(offline.destination);
    source.start(0, start);
  }
  const mix = await offline.startRendering();
  return encodeStereo(mix.getChannelData(0), mix.getChannelData(1), sampleRate);
}

export function encodeStereo(left: Float32Array, right: Float32Array, sampleRate: number) {
  const size = left.length * 4;
  const data = new DataView(new ArrayBuffer(44 + size));
  const text = (offset: number, value: string) =>
    [...value].forEach((letter, i) => data.setUint8(offset + i, letter.charCodeAt(0)));

  text(0, "RIFF");
  data.setUint32(4, 36 + size, true);
  text(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  text(36, "data");
  data.setUint32(40, size, true);

  // Attenuate only if the summed signals exceed full scale.
  let peak = 1;
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  for (let i = 0; i < left.length; i++) {
    data.setInt16(44 + i * 4, Math.round(left[i] * 32767 / peak), true);
    data.setInt16(46 + i * 4, Math.round(right[i] * 32767 / peak), true);
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}
