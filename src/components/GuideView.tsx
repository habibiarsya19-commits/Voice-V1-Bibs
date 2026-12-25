import { useState } from "react";
import { BookOpen } from "lucide-react";
import { VOICE_PROFILES } from "../types";
import { DesktopInstallButton } from "./DesktopInstallButton";

interface GuideViewProps {
  onGoToStudio: () => void;
}

const GUIDE_TIPS = [
  {
    number: "01",
    title: "Gunakan Tanda Baca yang Jelas",
    body: "Tanda koma membantu memberi jeda napas pendek di tengah kalimat panjang, sedangkan titik menutup gagasan dengan intonasi turun yang tenang seperti penyampaian di kelas.",
  },
  {
    number: "02",
    title: "Pisahkan Poin ke Paragraf Berbeda",
    body: "Untuk materi bernomor seperti langkah keselamatan atau prosedur praktikum, letakkan tiap poin pada paragraf tersendiri agar jeda antar paragraf tersisip secara akurat di dalam file WAV.",
  },
  {
    number: "03",
    title: "Sesuaikan Tempo dengan Kepadatan Materi",
    body: "Pilih tempo Sedang untuk narasi pembelajaran sehari-hari. Gunakan Lambat bila banyak istilah teknis baru, dan Cepat untuk ringkasan atau ulasan singkat di akhir sesi.",
  },
  {
    number: "04",
    title: "Manfaatkan File WAV untuk Slide & Video",
    body: "Audio yang diunduh berformat WAV mono 24 kHz 16-bit tanpa kompresi berlebih, sehingga bersih saat dimasukkan ke PowerPoint, Google Slides, maupun perangkat lunak penyunting video.",
  },
];

export function GuideView({ onGoToStudio }: GuideViewProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="panel-enter mx-auto max-w-[960px] px-5 py-8 sm:px-8 sm:py-10">
      <div className="mb-8 max-w-2xl">
        <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.15] font-semibold tracking-tight text-ink text-balance">
          Panduan Menyiapkan Naskah Narasi
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-ink-muted">
          Ringkasan praktis agar hasil pembacaan terdengar tenang, jelas, dan profesional layaknya
          pengajar di ruang kelas.
        </p>
      </div>

      {/* Editorial visual with resilient fallback */}
      <div className="card-hover mb-10 overflow-hidden rounded-2xl border border-hairline bg-panel">
        {imageError ? (
          <div className="flex aspect-[16/9] w-full flex-col items-center justify-center bg-gradient-to-br from-panel via-canvas to-accent-soft px-6 text-center">
            <BookOpen className="h-8 w-8 text-accent" aria-hidden="true" />
            <p className="mt-3 font-display text-lg font-medium text-ink">
              Meja Narasi Ruang Kelas
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Suasana tenang untuk menyiapkan materi ajar audio berbahasa Indonesia
            </p>
          </div>
        ) : (
          <img
            src="/src/assets/images/classroom_narration_desk_1798110090326.jpg"
            alt="Meja kayu ruang kelas modern dengan mikrofon, buku catatan terbuka, pena, dan secangkir teh dalam cahaya pagi yang tenang"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="aspect-[16/9] w-full object-cover transition-transform duration-500 ease-out hover:scale-[1.02]"
          />
        )}
      </div>

      {/* Numbered editorial tips */}
      <section aria-label="Tips penulisan naskah" className="grid grid-cols-1 gap-x-6 gap-y-6 md:grid-cols-2">
        {GUIDE_TIPS.map((tip) => (
          <div
            key={tip.number}
            className="card-hover rounded-2xl border border-hairline bg-paper p-6 hover:border-ink-subtle/40"
          >
            <span className="font-mono text-xs font-medium tabular-nums text-accent">
              {tip.number}.
            </span>
            <h2 className="mt-2 font-display text-xl font-semibold text-ink">{tip.title}</h2>
            <p className="mt-2 text-sm leading-[1.7] text-ink-muted">{tip.body}</p>
          </div>
        ))}
      </section>

      {/* Voice character overview */}
      <section aria-label="Profil suara pria" className="mt-12 rounded-2xl border border-hairline bg-paper p-6 sm:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              Karakter Suara Pria Tersedia
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Setiap karakter dapat dipadukan dengan catatan arahan gaya dan tempo pilihan Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToStudio}
            className="btn-tactile btn-sheen inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            Coba di Studio
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-hairline pt-6 md:grid-cols-3">
          {VOICE_PROFILES.map((voice) => (
            <div key={voice.id}>
              <h3 className="text-sm font-semibold text-ink">{voice.name}</h3>
              <p className="mt-0.5 text-xs font-medium text-accent">{voice.character}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{voice.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Desktop App & Keyboard Shortcuts */}
      <section
        aria-label="Versi desktop dan pintasan"
        className="card-hover mt-8 rounded-2xl border border-hairline bg-panel p-6 sm:p-8"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              Versi Desktop & Pintasan
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Pasang Ruang Baca di desktop sebagai jendela aplikasi mandiri tanpa bilah browser.
            </p>
          </div>
          <DesktopInstallButton variant="primary" label="Instal di Desktop" />
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-hairline pt-5 sm:grid-cols-3">
          <div>
            <p className="font-mono text-xs font-medium text-ink">Ctrl / Cmd + Enter</p>
            <p className="mt-1 text-xs text-ink-muted">Langsung membuat audio WAV dari naskah aktif.</p>
          </div>
          <div>
            <p className="font-mono text-xs font-medium text-ink">Spasi</p>
            <p className="mt-1 text-xs text-ink-muted">Putar atau jeda audio saat tidak sedang mengetik.</p>
          </div>
          <div>
            <p className="font-mono text-xs font-medium text-ink">Panah Kiri / Kanan</p>
            <p className="mt-1 text-xs text-ink-muted">Mundur atau maju 2 detik saat fokus di bilah waveform.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
