"use client";
import { useLanguage, LanguagePicker } from "@/app/language";
import Link from "next/link";
import { ArrowUpRight, ArrowRight, FileAudio, Layers3, SlidersHorizontal, Plus } from "lucide-react";
import { Brand } from "@/components/brand";
import Preview from "@/components/preview";
import "./home.css";

export default function Home() {
  const t = useLanguage();
  const steps = [
    [FileAudio, t("Pilih sumber", "Choose a source"), t("Unggah file audio atau tempel tautan satu video YouTube.", "Upload an audio file or paste a link to a single YouTube video.")],
    [Layers3, t("Pisahkan instrumen", "Separate instruments"), t("AI membagi lagu menjadi vokal, drum, bass, gitar, dan instrumen lain.", "AI splits the song into vocals, drums, bass, guitar, and other instruments.")],
    [SlidersHorizontal, t("Atur mix", "Adjust the mix"), t("Dengarkan tiap track, atur volume, atau simpan hasilnya dalam format WAV.", "Listen to each track, adjust the volume, or save your mix as a WAV file.")],
  ] as const;
  
  const questions = [
    [t("Format apa yang bisa saya unggah?", "Which formats can I upload?"), t("Studio menerima MP3, WAV, FLAC, M4A, AAC, OGG, MP4, dan WEBM. Batas bawaan unggahan adalah 100 MB.", "The studio accepts MP3, WAV, FLAC, M4A, AAC, OGG, MP4, and WEBM. The default upload limit is 100 MB.")],
    [t("Bisakah saya menggunakan tautan YouTube?", "Can I use a YouTube link?"), t("Ya. Pilih YouTube di studio, lalu tempel tautan satu video yang boleh kamu proses. Playlist tidak didukung.", "Yes. Select YouTube in the studio and paste a link to one video you have permission to process. Playlists are unsupported.")],
    [t("Bagaimana cara membuat versi karaoke?", "How do I make a karaoke version?"), t("Setelah pemisahan selesai, tekan M di track Vocals untuk mendengarkan musik tanpa vokal.", "Once separation is complete, press M on the Vocals track to hear the music without vocals.")],
    [t("Di mana audio diproses?", "Where is audio processed?"), t("Audio yang dipisahkan dikirim ke server untuk diproses. Jika kamu mengimpor stem yang sudah jadi, mixer memutarnya langsung di browser.", "Audio is sent to the server for separation. Imported stems play directly in your browser.")],
  ];
  return (
    <div className="home">
      <header>
        <nav>
          <Brand />
          <div className="links"><a href="#cara">{t("Cara kerja", "How it works")}</a><a href="#faq">FAQ</a></div>
          <div className="nav-actions">
            <LanguagePicker />
            <Link className="outline-link" href="/studio">{t("Buka studio", "Open studio")} <ArrowUpRight /></Link>
          </div>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div className="intro">
            <div className="kicker"><i /> {t("PEMISAH AUDIO AI", "AI AUDIO SEPARATOR")}</div>
            <h1>{t("Satu lagu.", "One song.")}<br /><em>{t("Lima track.", "Five tracks.")}</em></h1>
            <p>{t("Pisahkan vokal dan instrumen dari file atau video YouTube. Buat versi karaoke, latih bagian favoritmu, atau mulai remix.", "Separate vocals and instruments from a file or YouTube video. Make a karaoke version, practice your favorite part, or start a remix.")}</p>
            <div className="ctas">
              <Link className="start" href="/studio">{t("Mulai pisahkan", "Get started")} <ArrowRight /></Link>
              <a href="#cara">{t("Cara kerja", "How it works")} ↓</a>
            </div>
          </div>
          <Preview />
        </section>
        <section id="cara">
          <h2>{t("Cara kerja", "How it works")}</h2>
          <div className="steps">
            {steps.map(([Icon, title, copy], index) => (
              <article key={title}>
                <div><Icon /><span>0{index + 1}</span></div>
                <h3>{title}</h3><p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="faq">
          <h2>{t("Pertanyaan umum", "Frequently asked questions")}</h2>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}<Plus /></summary><p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <Brand />
        <div className="footer-links">
          <a href="#cara">{t("Cara kerja", "How it works")}</a>
          <a href="#faq">FAQ</a>
          <Link className="outline-link" href="/studio">
            {t("Buka studio", "Open studio")} <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
        <small>
          © 2026 Babs AI Voice. {t("Hak cipta dilindungi.", "All rights reserved.")}
          <a href="https://www.youtube.com/@babsaivoice" aria-label="YouTube @babsaivoice">
            <svg width="19" height="14" viewBox="0 0 24 17" aria-hidden="true">
              <path fill="#ff0033" d="M12 0C9 0 4.8.1 3 .5A3.5 3.5 0 0 0 .5 3C.1 4.6 0 6.7 0 8.5S.1 12.4.5 14A3.5 3.5 0 0 0 3 16.5c1.8.4 6 .5 9 .5s7.2-.1 9-.5a3.5 3.5 0 0 0 2.5-2.5c.4-1.6.5-3.7.5-5.5S23.9 4.6 23.5 3A3.5 3.5 0 0 0 21 .5C19.2.1 15 0 12 0Z" />
              <path fill="white" d="M9.6 4.9v7.2L16 8.5Z" />
            </svg>
            @babsaivoice
          </a>
        </small>
      </footer>
    </div>
  );
}
