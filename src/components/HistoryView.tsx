import { useState } from "react";
import { ArrowUpRight, Play, Trash2 } from "lucide-react";
import { TEMPO_OPTIONS, type HistoryEntry } from "../types";
import {
  formatDateId,
  formatDecimalId,
  formatNumberId,
  formatTimeClock,
} from "../utils/storage";

interface HistoryViewProps {
  entries: HistoryEntry[];
  onLoadEntry: (entry: HistoryEntry) => void;
  onRegenerateEntry: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onGoToStudio: () => void;
}

export function HistoryView({
  entries,
  onLoadEntry,
  onRegenerateEntry,
  onDeleteEntry,
  onClearAll,
  onGoToStudio,
}: HistoryViewProps) {
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  return (
    <div className="panel-enter mx-auto max-w-[960px] px-5 py-8 sm:px-8 sm:py-10">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.15] font-semibold tracking-tight text-ink">
            Riwayat Naskah
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
            <span className="font-mono tabular-nums">{entries.length} tersimpan</span>
            <span aria-hidden="true">·</span>
            <span>Disimpan lokal di browser ini</span>
          </div>
        </div>

        {entries.length > 0 ? (
          confirmClearAll ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-muted">Hapus semua riwayat?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClearAll(false);
                }}
                className="min-h-9 rounded-lg bg-warn px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="btn-tactile inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-ink-muted hover:bg-warn-soft hover:text-warn"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Hapus Semua
            </button>
          )
        ) : null}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-hairline bg-paper px-8 py-14 text-center">
          <h2 className="font-display text-xl font-semibold text-ink">
            Belum ada riwayat narasi
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
            Setiap kali Anda membuat audio di Studio, naskah beserta pengaturan karakter suara,
            tempo, dan jeda akan otomatis tercatat di sini.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="btn-tactile btn-sheen mt-6 inline-flex min-h-10 items-center justify-center rounded-lg bg-accent px-5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            Kembali ke Studio
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {entries.map((entry) => {
            const tempoLabel =
              TEMPO_OPTIONS.find((t) => t.id === entry.settings.tempo)?.label ?? "Sedang";
            const preview = entry.paragraphs
              .map((p) => p.text.trim())
              .filter(Boolean)
              .join(" ");

            return (
              <article
                key={entry.id}
                className="card-hover rounded-2xl border border-hairline bg-paper px-6 py-5 hover:border-ink-subtle/45 sm:px-7"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg font-semibold text-ink">
                      {entry.title}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                      {preview}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
                      <span>{entry.voiceLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Tempo {tempoLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Jeda {formatDecimalId(entry.settings.pauseSeconds)} dtk
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatTimeClock(entry.durationSeconds)}
                      </span>
                      {typeof entry.totalTokens === "number" && entry.totalTokens > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatNumberId(entry.totalTokens)} token
                          </span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{formatDateId(entry.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadEntry(entry)}
                      className="btn-tactile inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-ink-subtle"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Buka
                    </button>
                    <button
                      type="button"
                      onClick={() => onRegenerateEntry(entry)}
                      className="btn-tactile btn-sheen inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Buat Ulang
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`Hapus riwayat ${entry.title}`}
                      className="btn-tactile inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle hover:bg-warn-soft hover:text-warn"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
