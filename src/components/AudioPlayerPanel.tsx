import { useRef } from "react";
import { AlertCircle, Download, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { TEMPO_OPTIONS, type AudioSession } from "../types";
import {
  formatDecimalId,
  formatModelShortName,
  formatNumberId,
  formatTimeClock,
} from "../utils/storage";

interface AudioPlayerPanelProps {
  audioSession: AudioSession;
  isPlaying: boolean;
  currentTime: number;
  isStale: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onDownload: () => void;
  onRetry: () => void;
}

const SKELETON_WAVEFORM_HEIGHTS = [
  24, 38, 52, 34, 68, 82, 46, 28, 60, 74, 90, 56, 36, 48, 72, 64,
  40, 26, 54, 78, 86, 62, 42, 32, 58, 70, 50, 34, 46, 76, 84, 66,
  38, 28, 62, 80, 54, 40, 30, 52, 72, 60, 44, 32, 56, 74, 48, 26,
];

export function AudioPlayerPanel({
  audioSession,
  isPlaying,
  currentTime,
  isStale,
  onTogglePlay,
  onRestart,
  onSeek,
  onDownload,
  onRetry,
}: AudioPlayerPanelProps) {
  const scrubberRef = useRef<HTMLDivElement | null>(null);

  const duration = audioSession.durationSeconds || 0;
  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const tempoLabel = TEMPO_OPTIONS.find((t) => t.id === audioSession.tempo)?.label ?? "Sedang";

  const handleScrub = (clientX: number) => {
    const el = scrubberRef.current;
    if (!el || duration <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  if (audioSession.status === "idle") {
    return (
      <section
        aria-label="Pemutar audio"
        className="card-hover rounded-2xl border border-hairline bg-paper px-6 py-5"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">Pratinjau & Unduhan Audio</h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Tekan Buat Audio untuk mendengarkan narasi dan mengunduh file WAV.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-ink-subtle">
            WAV · 24 kHz · Mono
          </span>
        </div>
      </section>
    );
  }

  if (audioSession.status === "generating") {
    return (
      <section
        aria-label="Status pembuatan audio"
        aria-live="polite"
        className="panel-enter rounded-2xl border border-hairline bg-paper px-6 py-5"
      >
        <div className="flex flex-col gap-4">
          {/* Calm status header + metadata shimmer */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
              <p className="text-sm font-medium text-ink">
                {audioSession.progressText || "Menyiapkan suara narasi pengajar..."}
              </p>
            </div>
            <div className="skeleton-shimmer h-3.5 w-28 rounded-md" aria-hidden="true" />
          </div>

          {/* Exact-geometry player skeleton shimmer */}
          <div className="flex items-center gap-4" aria-hidden="true">
            <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <div className="flex h-12 items-center gap-[3px] px-1">
                {SKELETON_WAVEFORM_HEIGHTS.map((heightPct, idx) => (
                  <span
                    key={idx}
                    className="skeleton-shimmer flex-1 rounded-full"
                    style={{ height: `${heightPct}%` }}
                  />
                ))}
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <div className="skeleton-shimmer h-3 w-10 rounded" />
                <div className="skeleton-shimmer h-3 w-10 rounded" />
              </div>
            </div>
          </div>

          {/* Action row skeleton */}
          <div className="flex items-center justify-between border-t border-hairline pt-4" aria-hidden="true">
            <div className="skeleton-shimmer h-9 w-32 rounded-lg" />
            <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
          </div>
        </div>
      </section>
    );
  }

  if (audioSession.status === "error") {
    return (
      <section
        aria-label="Kesalahan audio"
        role="alert"
        className="panel-enter rounded-2xl border border-warn/30 bg-warn-soft px-6 py-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ink">Gagal membuat audio</p>
              <p className="mt-0.5 text-sm text-ink-muted">
                {audioSession.errorMessage || "Terjadi kendala saat menghubungi layanan suara."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="btn-tactile inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-hairline bg-paper px-4 py-2 text-sm font-medium text-ink hover:bg-canvas"
          >
            Coba Lagi
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Pemutar audio narasi"
      className="panel-enter card-hover rounded-2xl border border-hairline bg-paper px-6 py-5"
    >
      <div className="flex flex-col gap-4">
        {/* Header metadata row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            <span className="font-medium text-ink">{audioSession.voiceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Tempo {tempoLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Jeda {formatDecimalId(audioSession.pauseSeconds)} dtk</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              WAV {Math.round(audioSession.sampleRate / 1000)} kHz
            </span>
          </div>

          {isStale ? (
            <span className="text-xs font-medium text-warn">
              Naskah berubah — buat ulang untuk memperbarui
            </span>
          ) : null}
        </div>

        {/* Interactive waveform scrubber */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Jeda pemutaran" : "Putar audio"}
            className="btn-tactile btn-sheen inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {isPlaying ? (
              <Pause className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div
              ref={scrubberRef}
              role="slider"
              tabIndex={0}
              aria-label="Posisi pemutaran audio"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              aria-valuetext={`${formatTimeClock(currentTime)} dari ${formatTimeClock(duration)}`}
              onClick={(e) => handleScrub(e.clientX)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  onSeek(Math.min(duration, currentTime + 2));
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  onSeek(Math.max(0, currentTime - 2));
                }
              }}
              className="group/wave relative flex h-12 cursor-pointer items-center gap-[2px] rounded-lg px-1 transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {audioSession.peaks.map((peak, index) => {
                const barRatio = index / Math.max(1, audioSession.peaks.length - 1);
                const isPlayed = barRatio <= progressRatio;
                const heightPct = Math.round(Math.max(14, peak * 92));
                return (
                  <span
                    key={index}
                    aria-hidden="true"
                    className={`flex-1 rounded-full transition-colors duration-100 ${
                      isPlayed
                        ? "bg-accent"
                        : "bg-hairline group-hover/wave:bg-ink-subtle/35"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}

              {/* Paragraph segment boundary ticks */}
              {audioSession.segmentBounds.slice(1).map((bound) => {
                if (duration <= 0) return null;
                const leftPct = (bound.startSec / duration) * 100;
                return (
                  <span
                    key={bound.paragraphId}
                    aria-hidden="true"
                    title={`Awal paragraf ${bound.index + 1}`}
                    className="pointer-events-none absolute top-1 bottom-1 w-px bg-ink/20"
                    style={{ left: `${leftPct}%` }}
                  />
                );
              })}
            </div>

            <div className="mt-1 flex items-center justify-between font-mono text-xs tabular-nums text-ink-subtle">
              <span>{formatTimeClock(currentTime)}</span>
              <span>{formatTimeClock(duration)}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          <button
            type="button"
            onClick={onRestart}
            className="btn-tactile inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Putar dari Awal
          </button>

          <button
            type="button"
            onClick={onDownload}
            className="btn-tactile btn-sheen inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-accent bg-accent-soft px-4 py-2 text-sm font-medium text-accent hover:bg-accent hover:text-white"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Unduh WAV
          </button>
        </div>

        {/* Actual token usage line */}
        {audioSession.usage ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-hairline pt-3 text-xs text-ink-subtle">
            {audioSession.usage.cached ? (
              <span>Diambil dari cache server · 0 permintaan baru</span>
            ) : (
              <>
                <span className="font-medium text-ink-muted">
                  Terpakai {audioSession.usage.isEstimate ? "~" : ""}
                  {formatNumberId(audioSession.usage.totalTokens)} token
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatNumberId(audioSession.usage.inputTokens)} input
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatNumberId(audioSession.usage.outputTokens)} output
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {audioSession.usage.requestsUsed} permintaan
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatModelShortName(audioSession.usage.modelUsed)}</span>
              </>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
