const statuses: Record<string, string> = {
  "Audio siap diputar.": "Audio ready to play.",
  "Menyiapkan waveform…": "Preparing waveforms…",
  "Beberapa track gagal dimuat.": "Some tracks failed to load.",
  "Track tidak tersedia.": "Track unavailable.",
  "Server gagal mengirim track.": "Server failed to send the track.",
  "Waktu unduh habis.": "Download timed out.",
  "Unduhan terputus. Periksa koneksi.": "Download interrupted. Check your connection.",
  "Audio siap diputar, tetapi gagal disimpan.": "Audio ready, but local saving failed.",
  "Audio lokal tidak tersedia.": "Local audio unavailable.",
  "Audio dimuat dari perangkat ini.": "Audio loaded from this device.",
  "Pilih file, tempel tautan YouTube, atau impor stem.": "Choose a file, paste a YouTube link, or import stems.",
  "Audio tidak dapat diputar.": "Unable to play audio.",
  "Pilih titik B minimal 0,1 detik setelah A.": "Set B at least 0.1 seconds after A.",
  "Loop A–B aktif.": "A–B loop enabled.",
  "Membaca audio…": "Reading audio…",
  "Aktifkan setidaknya satu track dan naikkan volumenya.": "Enable at least one track and turn up its volume.",
  "Ekspor gagal. Coba bagian A–B yang lebih pendek.": "Export failed. Try a shorter A–B section.",
  "Ulangi lagu aktif.": "Repeat song enabled.",
  "Tentukan titik B.": "Set point B.",
  "Loop dinonaktifkan.": "Loop disabled.",
  "Mengambil audio YouTube": "Fetching YouTube audio",
  "Mengekstrak audio": "Extracting audio",
  "Menunggu antrean": "Waiting in queue",
  "Memproses audio": "Processing audio",
  "Menyiapkan audio": "Preparing audio",
  "Memisahkan instrumen": "Separating instruments",
  "Menyiapkan hasil": "Preparing results",
  "Tempel tautan satu video YouTube yang valid.": "Paste a valid link to a single YouTube video.",
  "Format file tidak didukung.": "Unsupported file format.",
  "Mengirim tautan YouTube…": "Sending YouTube link…",
  "Mengunggah audio…": "Uploading audio…",
  "Menunggu konfirmasi…": "Waiting for confirmation…",
  "ID proses tidak tersedia.": "Job ID unavailable.",
  "Gagal memuat audio.": "Failed to load audio.",
  "File terlalu besar.": "File too large.",
  "Hasil tidak ditemukan atau sudah kedaluwarsa.": "Results missing or expired.",
  "Periksa format audio atau tautan video.": "Check the audio format or video link.",
  "Koneksi ke server gagal. Coba lagi.": "Server connection failed. Try again.",
  "Memeriksa status…": "Checking status…",
  "Pemisahan gagal. Coba sumber audio lain.": "Separation failed. Try another audio source.",
  "Alamat track tidak valid.": "Invalid track URL.",
  "Lima track siap diputar.": "Five tracks ready to play.",
  "Selesai · Unduh masing-masing track di bawah": "Done · Download individual tracks below",
  "Pemantauan dihentikan.": "Monitoring stopped.",
  "Penyimpanan lokal diblokir.": "Local storage blocked.",
};

export function translateStatus(message: string, t: (id: string, en: string) => string) {
  const english = statuses[message] ?? message
    .replace(/^Mengunggah audio · /, "Uploading audio · ")
    .replace(/^Mengunduh track /, "Downloading tracks ")
    .replace(/^Memuat /, "Loading ")
    .replace(/^Track tidak tersedia: /, "Track unavailable: ")
    .replace(/^Gagal memuat: (.*)\. Coba impor per track\.$/, "Failed to load: $1. Try importing each track separately.")
    .replace(/^(\d+) track siap diputar\.$/, (_, count) => count + (count === "1" ? " track" : " tracks") + " ready to play.");
  return t(message, english);
}
