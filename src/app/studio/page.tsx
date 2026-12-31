"use client";
import { useLanguage, LanguagePicker } from "@/app/language";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useStore } from "zustand";
import { Brand } from "@/components/brand";
import { createMixer } from "./mixer";
import { Player } from "./player";
import { UploadPanel } from "./upload-panel";
import "./studio.css";

export default function Studio() {
  const t = useLanguage();
  const [client] = useState(() => new QueryClient());
  const [mixer] = useState(createMixer);
  const busy = useStore(mixer.store, s => s.busy);
  useEffect(() => {
    function restoreAudio() {
      if (!document.hidden) mixer.resumeAudio();
    }
    document.addEventListener("visibilitychange", restoreAudio);
    window.addEventListener("pageshow", restoreAudio);
    return () => {
      document.removeEventListener("visibilitychange", restoreAudio);
      window.removeEventListener("pageshow", restoreAudio);
    };
  }, [mixer]);
  useEffect(() => () => {
    mixer.dispose();
    client.clear();
  }, [mixer, client]);

  return (
    <QueryClientProvider client={client}>
      <div className="studio">
        <header>
          <nav>
            <Brand />
            <div className="studio-nav-actions">
              <LanguagePicker />
              <label className="button">
                <Upload />{t("Impor stem", "Import stems")}
                <input id="bulk" type="file" accept="audio/*" multiple disabled={busy}
                  onChange={e => {
                    void mixer.importFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }} />
              </label>
            </div>
          </nav>
        </header>
        <main>
          <UploadPanel mixer={mixer} />
          <Player mixer={mixer} />
        </main>
      </div>
    </QueryClientProvider>
  );
}
