import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, Volume2 } from "lucide-react";
import {
  SAMPLE_SCRIPTS,
  TEMPO_OPTIONS,
  VOICE_PROFILES,
  type AudioSession,
  type DailyQuotaRecord,
  type QuotaSnapshot,
  type ScriptParagraph,
  type TempoId,
  type VoiceId,
  type VoiceSettings,
} from "../types";
import {
  countWords,
  estimateDurationSeconds,
  estimateScriptTokens,
  formatDecimalId,
  formatTimeClock,
} from "../utils/storage";
import { AudioPlayerPanel } from "./AudioPlayerPanel";
import { QuotaPanel } from "./QuotaPanel";

interface StudioViewProps {
  title: string;
  paragraphs: ScriptParagraph[];
  settings: VoiceSettings;
  audioSession: AudioSession;
  isPlaying: boolean;
  currentTime: number;
  activeParagraphId: string | null;
  isStale: boolean;
  onChangeTitle: (value: string) => void;
  onUpdateParagraph: (id: string, text: string) => void;
  onAddParagraph: () => void;
  onRemoveParagraph: (id: string) => void;
  onMoveParagraph: (index: number, direction: -1 | 1) => void;
  onClearScript: () => void;
  onLoadSample: (sampleId: string) => void;
  onChangeSettings: (next: Partial<VoiceSettings>) => void;
  onGenerate: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onDownload: () => void;
  quotaRecord: DailyQuotaRecord;
  quotaSnapshot: QuotaSnapshot | null;
  onUpdateDailyLimit: (newLimit: number) => void;
  onResetTodayQuota: () => void;
}

function AutoTextarea({
  id,
  value,
  placeholder,
  onChange,
  ariaLabel,
}: {
  id: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(76, el.scrollHeight)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      rows={2}
      className="w-full resize-none overflow-hidden bg-transparent text-[16px] leading-[1.7] text-ink placeholder:text-ink-subtle/75 focus:outline-none"
    />
  );
}

export function StudioView({
  title,
  paragraphs,
  settings,
  audioSession,
  isPlaying,
  currentTime,
  activeParagraphId,
  isStale,
  onChangeTitle,
  onUpdateParagraph,
  onAddParagraph,
  onRemoveParagraph,
  onMoveParagraph,
  onClearScript,
  onLoadSample,
  onChangeSettings,
  onGenerate,
  onTogglePlay,
  onRestart,
  onSeek,
  onDownload,
  quotaRecord,
  quotaSnapshot,
  onUpdateDailyLimit,
  onResetTodayQuota,
}: StudioViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const nonEmptyCount = paragraphs.filter((p) => p.text.trim().length > 0).length;
  const wordCount = countWords(paragraphs);
  const currentTempo = TEMPO_OPTIONS.find((t) => t.id === settings.tempo) ?? TEMPO_OPTIONS[1];
  const estSeconds = estimateDurationSeconds(
    paragraphs,
    currentTempo.wordsPerSecond,
    settings.pauseSeconds,
  );
  const estimatedTokens = estimateScriptTokens(
    paragraphs,
    settings.styleNote,
    estSeconds,
    settings.synthesisMode,
  );
  const isGenerating = audioSession.status === "generating";
  const canGenerate = nonEmptyCount > 0;

  return (
    <div className="panel-enter mx-auto max-w-[1200px] px-5 py-8 sm:px-8 sm:py-10">
      {/* Quiet page heading */}
      <div className="mb-8 max-w-2xl">
        <h1 className="font-display text-[clamp(1.85rem,3.2vw,2.5rem)] leading-[1.15] font-semibold tracking-tight text-ink text-balance">
          Studio Narasi Pengajar
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-ink-muted">
          Susun naskah berbahasa Indonesia per paragraf, pilih karakter suara pria dan jeda yang
          pas, lalu hasilkan file audio WAV yang tenang dan jernih.
        </p>
      </div>

      {/* Two-zone classroom sandbox split */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Zone (~65%): Reading sheet + Audio player */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          <section
            aria-label="Lembar naskah"
            className="rounded-2xl border border-hairline bg-paper"
          >
            {/* Title & live script summary */}
            <div className="border-b border-hairline px-6 py-5 sm:px-8">
              <label htmlFor="script-title" className="sr-only">
                Judul naskah
              </label>
              <input
                id="script-title"
                type="text"
                value={title}
                onChange={(e) => onChangeTitle(e.target.value)}
                placeholder="Judul naskah materi ajar..."
                className="w-full bg-transparent font-display text-xl font-semibold tracking-tight text-ink placeholder:text-ink-subtle/70 focus:outline-none sm:text-2xl"
              />
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                <span className="font-mono tabular-nums">{nonEmptyCount} paragraf</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{wordCount} kata</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Est. {formatTimeClock(estSeconds)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Bahasa Indonesia</span>
              </div>
            </div>

            {/* Paragraph blocks separated by hairline dividers & exact pause lines */}
            <div>
              {paragraphs.map((para, index) => {
                const isActivePlaying = activeParagraphId === para.id && isPlaying;
                const isLast = index === paragraphs.length - 1;
                const bound = audioSession.segmentBounds.find((b) => b.paragraphId === para.id);

                return (
                  <div key={para.id}>
                    <div
                      className={`group px-6 py-5 transition-colors duration-200 sm:px-8 ${
                        isActivePlaying
                          ? "bg-accent-soft/65"
                          : "hover:bg-canvas/55 focus-within:bg-canvas/45"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 text-xs text-ink-subtle">
                          <label
                            htmlFor={`para-${para.id}`}
                            className="font-medium text-ink-muted"
                          >
                            Paragraf {index + 1}
                          </label>
                          {isActivePlaying ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-accent">Sedang dibaca</span>
                            </>
                          ) : bound && audioSession.status === "ready" && !isStale ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onSeek(bound.startSec)}
                                className="font-mono tabular-nums text-ink-subtle transition-colors hover:text-accent"
                              >
                                {formatTimeClock(bound.startSec)}
                              </button>
                            </>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1 opacity-100 sm:opacity-75 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => onMoveParagraph(index, -1)}
                            disabled={index === 0}
                            aria-label={`Pindahkan paragraf ${index + 1} ke atas`}
                            className="btn-tactile inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveParagraph(index, 1)}
                            disabled={isLast}
                            aria-label={`Pindahkan paragraf ${index + 1} ke bawah`}
                            className="btn-tactile inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveParagraph(para.id)}
                            disabled={paragraphs.length <= 1}
                            aria-label={`Hapus paragraf ${index + 1}`}
                            className="btn-tactile inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-warn-soft hover:text-warn disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <AutoTextarea
                        id={`para-${para.id}`}
                        value={para.text}
                        placeholder="Tulis kalimat atau paragraf yang ingin dibacakan..."
                        ariaLabel={`Isi paragraf ${index + 1}`}
                        onChange={(val) => onUpdateParagraph(para.id, val)}
                      />
                    </div>

                    {!isLast ? (
                      <div
                        aria-hidden="true"
                        className="flex items-center gap-3 px-6 sm:px-8"
                      >
                        <div className="h-px flex-1 bg-hairline" />
                        <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
                          Jeda {formatDecimalId(settings.pauseSeconds)} dtk
                        </span>
                        <div className="h-px flex-1 bg-hairline" />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Reading sheet footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-6 py-4 sm:px-8">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onAddParagraph}
                  disabled={paragraphs.length >= 20}
                  className="btn-tactile inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hairline bg-canvas px-3.5 py-2 text-sm font-medium text-ink hover:border-ink-subtle disabled:opacity-45"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Paragraf
                </button>

                <label htmlFor="sample-picker" className="sr-only">
                  Pilih contoh naskah
                </label>
                <select
                  id="sample-picker"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      onLoadSample(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="min-h-10 cursor-pointer rounded-lg border border-hairline bg-paper px-3 py-2 text-sm text-ink-muted transition-colors hover:border-ink-subtle hover:text-ink"
                >
                  <option value="" disabled>
                    Muat contoh naskah...
                  </option>
                  {SAMPLE_SCRIPTS.map((sample) => (
                    <option key={sample.id} value={sample.id}>
                      {sample.label}
                    </option>
                  ))}
                </select>
              </div>

              {confirmClear ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-muted">Kosongkan naskah?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearScript();
                      setConfirmClear(false);
                    }}
                    className="btn-tactile min-h-9 rounded-md bg-warn px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                  >
                    Ya, Bersihkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="btn-tactile min-h-9 rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="btn-tactile min-h-10 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-ink-muted hover:text-warn"
                >
                  Bersihkan
                </button>
              )}
            </div>
          </section>

          {/* Audio Player directly beneath reading sheet */}
          <AudioPlayerPanel
            audioSession={audioSession}
            isPlaying={isPlaying}
            currentTime={currentTime}
            isStale={isStale}
            onTogglePlay={onTogglePlay}
            onRestart={onRestart}
            onSeek={onSeek}
            onDownload={onDownload}
            onRetry={onGenerate}
          />
        </div>

        {/* Right Zone (~35%): Calm voice & pacing control deck + Quota panel */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
        <aside
          aria-label="Pengaturan suara dan tempo"
          className="rounded-2xl border border-hairline bg-panel p-6"
        >
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-base font-semibold text-ink">Pengaturan Narasi</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Sesuaikan karakter pengajar, tempo bicara, dan jeda antar paragraf.
              </p>
            </div>

            {/* Male Indonesian Voice Selection */}
            <fieldset>
              <legend className="mb-2.5 text-xs font-semibold text-ink-muted">
                Karakter Suara Pria
              </legend>
              <div className="flex flex-col gap-2">
                {VOICE_PROFILES.map((voice) => {
                  const selected = settings.voiceId === voice.id;
                  return (
                    <button
                      key={voice.id}
                      type="button"
                      onClick={() => onChangeSettings({ voiceId: voice.id as VoiceId })}
                      aria-pressed={selected}
                      className={`card-hover w-full rounded-xl border px-4 py-3 text-left ${
                        selected
                          ? "border-accent bg-paper text-ink shadow-xs"
                          : "border-transparent bg-canvas/70 text-ink-muted hover:border-hairline hover:bg-paper/90 hover:text-ink"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{voice.name}</span>
                        <span
                          className={`text-xs ${
                            selected ? "font-medium text-accent" : "text-ink-subtle"
                          }`}
                        >
                          {voice.character}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {voice.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="h-px bg-hairline" />

            {/* Tempo Segmented Control */}
            <div>
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">Tempo Baca</span>
                <span className="text-xs text-ink-subtle">{currentTempo.caption}</span>
              </div>
              <div
                role="group"
                aria-label="Pilih tempo baca"
                className="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1"
              >
                {TEMPO_OPTIONS.map((option) => {
                  const selected = settings.tempo === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => onChangeSettings({ tempo: option.id as TempoId })}
                      aria-pressed={selected}
                      className={`btn-tactile min-h-10 whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium ${
                        selected
                          ? "bg-paper text-ink shadow-xs"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pause Duration Slider */}
            <div>
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <label htmlFor="pause-range" className="text-xs font-semibold text-ink-muted">
                  Jeda Antar Paragraf
                </label>
                <span className="font-mono text-sm font-medium tabular-nums text-ink">
                  {formatDecimalId(settings.pauseSeconds)} dtk
                </span>
              </div>
              <input
                id="pause-range"
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={settings.pauseSeconds}
                onChange={(e) =>
                  onChangeSettings({ pauseSeconds: Number.parseFloat(e.target.value) })
                }
                className="pause-slider"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums text-ink-subtle">
                <span>0,0</span>
                <span>1,0</span>
                <span>2,0</span>
                <span>3,0</span>
              </div>
            </div>

            {/* Synthesis Mode Toggle */}
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">Mode Penggabungan</span>
                <span className="text-[11px] text-ink-subtle">
                  {settings.synthesisMode === "smart" ? "1 permintaan API" : "Per paragraf"}
                </span>
              </div>
              <div
                role="group"
                aria-label="Pilih mode penggabungan audio"
                className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1"
              >
                <button
                  type="button"
                  onClick={() => onChangeSettings({ synthesisMode: "smart" })}
                  aria-pressed={settings.synthesisMode === "smart"}
                  className={`btn-tactile min-h-9 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium ${
                    settings.synthesisMode === "smart"
                      ? "bg-paper text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Hemat Kuota
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSettings({ synthesisMode: "exact" })}
                  aria-pressed={settings.synthesisMode === "exact"}
                  className={`btn-tactile min-h-9 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium ${
                    settings.synthesisMode === "exact"
                      ? "bg-paper text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Jeda Presisi
                </button>
              </div>
            </div>

            {/* Style Direction */}
            <div>
              <label
                htmlFor="style-note"
                className="mb-2 block text-xs font-semibold text-ink-muted"
              >
                Arahan Gaya Pengajar
              </label>
              <textarea
                id="style-note"
                rows={2}
                maxLength={240}
                value={settings.styleNote}
                onChange={(e) => onChangeSettings({ styleNote: e.target.value })}
                placeholder="Mis. tenang, jelas, tekan istilah teknis secara rapi..."
                className="w-full resize-none rounded-xl border border-hairline bg-paper px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
            </div>

            <div className="h-px bg-hairline" />

            {/* Summary & Action */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Estimasi durasi akhir</span>
                <span className="font-mono text-sm font-medium tabular-nums text-ink">
                  {formatTimeClock(estSeconds)}
                </span>
              </div>
              <button
                type="button"
                onClick={onGenerate}
                disabled={isGenerating || !canGenerate}
                className="btn-tactile btn-sheen inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                {isGenerating ? "Membuat Narasi Audio..." : "Buat Audio WAV"}
              </button>
            </div>
          </div>
        </aside>

        <QuotaPanel
          estimatedTokens={estimatedTokens}
          lastUsage={audioSession.usage}
          quotaRecord={quotaRecord}
          quotaSnapshot={quotaSnapshot}
          onUpdateDailyLimit={onUpdateDailyLimit}
          onResetToday={onResetTodayQuota}
        />
        </div>
      </div>
    </div>
  );
}
