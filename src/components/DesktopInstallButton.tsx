import { useState } from "react";
import { MonitorDown, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface DesktopInstallButtonProps {
  variant?: "primary" | "subtle";
  label?: string;
}

export function DesktopInstallButton({
  variant = "subtle",
  label = "Instal Aplikasi Desktop",
}: DesktopInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Sembunyikan jika sudah berjalan sebagai jendela aplikasi desktop/standalone
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === "primary"
      ? "btn-tactile btn-sheen inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
      : "btn-tactile inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-panel hover:text-ink";

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        <MonitorDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>

      {showGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="desktop-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="panel-enter w-full max-w-md rounded-2xl border border-hairline bg-paper p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="desktop-install-title"
                  className="font-display text-xl font-semibold text-ink"
                >
                  Pasang Ruang Baca di Desktop
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Jalankan Ruang Baca di jendela tersendiri tanpa bilah alamat browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan instalasi"
                className="btn-tactile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-5 space-y-2.5 border-t border-hairline pt-4 text-sm leading-relaxed text-ink">
                <li>1. Buka aplikasi ini di Safari.</li>
                <li>2. Ketuk tombol Bagikan pada bilah bawah atau atas.</li>
                <li>3. Pilih Tambah ke Layar Utama, lalu konfirmasi.</li>
              </ol>
            ) : (
              <div className="mt-5 space-y-4 border-t border-hairline pt-4 text-sm leading-relaxed text-ink">
                <div>
                  <p className="font-semibold text-ink">Windows & Linux (Chrome / Edge)</p>
                  <p className="mt-0.5 text-ink-muted">
                    Buka aplikasi di tab browser penuh, lalu klik ikon instal di sisi kanan bilah
                    alamat atau buka menu Browser dan pilih Instal Ruang Baca.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-ink">macOS (Safari / Chrome / Edge)</p>
                  <p className="mt-0.5 text-ink-muted">
                    Pada Safari, pilih menu File lalu Tambah ke Dock. Pada Chrome atau Edge, pilih
                    ikon instal di bilah alamat untuk membuat pintasan aplikasi.
                  </p>
                </div>
                <p className="border-t border-hairline pt-3 text-xs text-ink-subtle">
                  Catatan: Naskah dan riwayat tetap tersimpan lokal di perangkat Anda, sedangkan
                  pembuatan suara baru tetap memerlukan koneksi internet.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-tactile btn-sheen mt-6 inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
            >
              Mengerti
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
