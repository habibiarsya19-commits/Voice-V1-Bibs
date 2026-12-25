import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { DesktopInstallButton } from "./components/DesktopInstallButton";
import { GuideView } from "./components/GuideView";
import { HistoryView } from "./components/HistoryView";
import { OfflineBanner } from "./components/OfflineBanner";
import { StudioView } from "./components/StudioView";
import { TopBar } from "./components/TopBar";
import {
  SAMPLE_SCRIPTS,
  VOICE_PROFILES,
  type AudioSession,
  type DailyQuotaRecord,
  type HistoryEntry,
  type QuotaSnapshot,
  type ScriptParagraph,
  type TempoId,
  type TokenUsage,
  type ViewId,
  type VoiceSettings,
} from "./types";
import {
  base64ToBlobUrl,
  buildSignature,
  createEmptyQuotaRecord,
  loadDraft,
  loadHistory,
  loadQuotaRecord,
  saveDraft,
  saveHistory,
  saveQuotaRecord,
  slugifyFilename,
} from "./utils/storage";

interface SynthesizeResponse {
  audioBase64: string;
  mimeType: string;
  sampleRate: number;
  durationSeconds: number;
  peaks: number[];
  segmentBounds: Array<{
    index: number;
    paragraphId: string;
    startSec: number;
    endSec: number;
  }>;
  voiceLabel: string;
  tempo: TempoId;
  pauseSeconds: number;
  usage?: TokenUsage;
  quotaSnapshot?: QuotaSnapshot;
}

const INITIAL_AUDIO_SESSION: AudioSession = {
  status: "idle",
  audioUrl: null,
  mimeType: "audio/wav",
  sampleRate: 24000,
  durationSeconds: 0,
  peaks: [],
  segmentBounds: [],
  generatedSignature: null,
  voiceLabel: `${VOICE_PROFILES[0].name} — ${VOICE_PROFILES[0].character}`,
  tempo: "medium",
  pauseSeconds: 0.8,
  errorMessage: null,
  progressText: "",
  usage: null,
};

function createParagraphId(): string {
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const initialDraft = useMemo(() => loadDraft(), []);

  const [activeView, setActiveView] = useState<ViewId>("studio");
  const [title, setTitle] = useState<string>(initialDraft.title);
  const [paragraphs, setParagraphs] = useState<ScriptParagraph[]>(initialDraft.paragraphs);
  const [settings, setSettings] = useState<VoiceSettings>(initialDraft.settings);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [quotaRecord, setQuotaRecord] = useState<DailyQuotaRecord>(() => loadQuotaRecord());
  const [quotaSnapshot, setQuotaSnapshot] = useState<QuotaSnapshot | null>(null);
  const [audioSession, setAudioSession] = useState<AudioSession>(INITIAL_AUDIO_SESSION);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  // Persist active draft locally whenever edited
  useEffect(() => {
    saveDraft({ title, paragraphs, settings });
  }, [title, paragraphs, settings]);

  // Persist history entries locally
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Persist daily quota tracker locally
  useEffect(() => {
    saveQuotaRecord(quotaRecord);
  }, [quotaRecord]);

  // Fetch current server quota/cooldown status on mount (0 Gemini API calls)
  useEffect(() => {
    fetch("/api/tts/quota")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: QuotaSnapshot | null) => {
        if (data && Array.isArray(data.models)) {
          setQuotaSnapshot(data);
        }
      })
      .catch(() => {
        // Abaikan jika server sedang luring
      });
  }, []);

  // Clean up object URLs and toast timer on unmount
  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const currentSignature = useMemo(
    () => buildSignature(paragraphs, settings),
    [paragraphs, settings],
  );

  const isStale =
    audioSession.status === "ready" &&
    audioSession.generatedSignature !== null &&
    audioSession.generatedSignature !== currentSignature;

  const canGenerate = paragraphs.some((p) => p.text.trim().length > 0);

  const activeParagraphId = useMemo(() => {
    if (audioSession.status !== "ready" || !isPlaying || isStale) return null;
    const hit = audioSession.segmentBounds.find(
      (b) => currentTime >= b.startSec && currentTime < b.endSec,
    );
    return hit ? hit.paragraphId : null;
  }, [audioSession.segmentBounds, audioSession.status, currentTime, isPlaying, isStale]);

  const stopAudioPlayback = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const synthesizeAudio = useCallback(
    async (
      targetTitle: string,
      targetParagraphs: ScriptParagraph[],
      targetSettings: VoiceSettings,
    ) => {
      const nonEmpty = targetParagraphs.filter((p) => p.text.trim().length > 0);
      if (nonEmpty.length === 0) {
        showToast("Tulis minimal satu paragraf sebelum membuat audio.");
        return;
      }

      stopAudioPlayback();
      setActiveView("studio");

      setAudioSession((prev) => ({
        ...prev,
        status: "generating",
        errorMessage: null,
        progressText:
          nonEmpty.length > 1 && targetSettings.synthesisMode === "exact"
            ? `Menyintesis ${nonEmpty.length} paragraf dan menyisipkan jeda...`
            : "Sedang menghasilkan suara narasi pengajar...",
      }));

      try {
        const response = await fetch("/api/tts/synthesize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paragraphs: nonEmpty.map((p) => ({ id: p.id, text: p.text.trim() })),
            voiceId: targetSettings.voiceId,
            tempo: targetSettings.tempo,
            pauseSeconds: targetSettings.pauseSeconds,
            styleNote: targetSettings.styleNote,
            synthesisMode: targetSettings.synthesisMode,
          }),
        });

        const payload = (await response.json().catch(() => ({}))) as Partial<SynthesizeResponse> & {
          error?: string;
        };

        if (payload.quotaSnapshot && Array.isArray(payload.quotaSnapshot.models)) {
          setQuotaSnapshot(payload.quotaSnapshot);
        }

        if (!response.ok || !payload.audioBase64) {
          throw new Error(payload.error || "Gagal memproses permintaan suara.");
        }

        const nextUrl = base64ToBlobUrl(payload.audioBase64, payload.mimeType || "audio/wav");
        if (activeUrlRef.current) {
          URL.revokeObjectURL(activeUrlRef.current);
        }
        activeUrlRef.current = nextUrl;

        const signature = buildSignature(targetParagraphs, targetSettings);
        const entryTitle = targetTitle.trim() || "Naskah Tanpa Judul";
        const voiceLabel = payload.voiceLabel || "Aris — Tenang & Berwibawa";
        const durationSeconds = payload.durationSeconds ?? 0;
        const usage = payload.usage ?? null;

        setAudioSession({
          status: "ready",
          audioUrl: nextUrl,
          mimeType: payload.mimeType || "audio/wav",
          sampleRate: payload.sampleRate || 24000,
          durationSeconds,
          peaks: Array.isArray(payload.peaks) ? payload.peaks : [],
          segmentBounds: Array.isArray(payload.segmentBounds) ? payload.segmentBounds : [],
          generatedSignature: signature,
          voiceLabel,
          tempo: payload.tempo ?? targetSettings.tempo,
          pauseSeconds: payload.pauseSeconds ?? targetSettings.pauseSeconds,
          errorMessage: null,
          progressText: "",
          usage,
        });

        // Update local daily quota record when real API requests were spent
        if (usage && !usage.cached && usage.requestsUsed > 0) {
          setQuotaRecord((prev) => {
            const current = loadQuotaRecord();
            const base = current.dateKey === prev.dateKey ? prev : current;
            return {
              ...base,
              totalInputTokens: base.totalInputTokens + usage.inputTokens,
              totalOutputTokens: base.totalOutputTokens + usage.outputTokens,
              totalTokens: base.totalTokens + usage.totalTokens,
              requestsByModel: {
                ...base.requestsByModel,
                [usage.modelUsed]: (base.requestsByModel[usage.modelUsed] ?? 0) + usage.requestsUsed,
              },
            };
          });
        }

        const newEntry: HistoryEntry = {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: entryTitle,
          paragraphs: targetParagraphs.map((p) => ({ ...p })),
          settings: { ...targetSettings },
          createdAt: new Date().toISOString(),
          durationSeconds,
          voiceLabel,
          totalTokens: usage && !usage.cached ? usage.totalTokens : undefined,
          requestsUsed: usage ? usage.requestsUsed : undefined,
        };

        setHistory((prev) => [newEntry, ...prev].slice(0, 40));
        showToast(
          usage?.cached
            ? "Audio WAV dimuat dari cache (0 permintaan baru)."
            : "Audio WAV siap diputar dan diunduh.",
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat membuat audio. Silakan coba lagi.";
        setAudioSession((prev) => ({
          ...prev,
          status: "error",
          errorMessage: message,
          progressText: "",
        }));
      }
    },
    [showToast, stopAudioPlayback],
  );

  const handleGenerateCurrent = useCallback(() => {
    void synthesizeAudio(title, paragraphs, settings);
  }, [paragraphs, settings, synthesizeAudio, title]);

  const handleTogglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSession.audioUrl) return;
    if (el.paused) {
      el.play().catch(() => {
        showToast("Browser menahan pemutaran otomatis. Silakan tekan tombol Putar kembali.");
      });
    } else {
      el.pause();
    }
  }, [audioSession.audioUrl, showToast]);

  const handleRestart = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSession.audioUrl) return;
    el.currentTime = 0;
    setCurrentTime(0);
    el.play().catch(() => {});
  }, [audioSession.audioUrl]);

  const handleSeek = useCallback((timeSec: number) => {
    const el = audioRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(el.duration || timeSec, timeSec));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const handleDownload = useCallback(() => {
    if (!audioSession.audioUrl) return;
    const link = document.createElement("a");
    link.href = audioSession.audioUrl;
    link.download = slugifyFilename(title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast("Mengunduh file audio WAV...");
  }, [audioSession.audioUrl, showToast, title]);

  const handleUpdateParagraph = useCallback((id: string, text: string) => {
    setParagraphs((prev) => prev.map((p) => (p.id === id ? { ...p, text } : p)));
  }, []);

  const handleAddParagraph = useCallback(() => {
    setParagraphs((prev) => {
      if (prev.length >= 20) return prev;
      return [...prev, { id: createParagraphId(), text: "" }];
    });
  }, []);

  const handleRemoveParagraph = useCallback((id: string) => {
    setParagraphs((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const handleMoveParagraph = useCallback((index: number, direction: -1 | 1) => {
    setParagraphs((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  }, []);

  const handleClearScript = useCallback(() => {
    stopAudioPlayback();
    setTitle("");
    setParagraphs([{ id: createParagraphId(), text: "" }]);
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setAudioSession(INITIAL_AUDIO_SESSION);
    showToast("Naskah telah dikosongkan.");
  }, [showToast, stopAudioPlayback]);

  const handleLoadSample = useCallback(
    (sampleId: string) => {
      const found = SAMPLE_SCRIPTS.find((s) => s.id === sampleId);
      if (!found) return;
      stopAudioPlayback();
      setTitle(found.title);
      setParagraphs(found.paragraphs.map((p) => ({ id: createParagraphId(), text: p.text })));
      showToast(`Memuat contoh: ${found.label}`);
    },
    [showToast, stopAudioPlayback],
  );

  const handleChangeSettings = useCallback((next: Partial<VoiceSettings>) => {
    setSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const handleLoadHistoryEntry = useCallback(
    (entry: HistoryEntry) => {
      stopAudioPlayback();
      setTitle(entry.title);
      setParagraphs(entry.paragraphs.map((p) => ({ ...p })));
      setSettings({ ...entry.settings });
      setActiveView("studio");
      showToast(`Naskah "${entry.title}" dimuat ke Studio.`);
    },
    [showToast, stopAudioPlayback],
  );

  const handleRegenerateHistoryEntry = useCallback(
    (entry: HistoryEntry) => {
      const restoredParagraphs = entry.paragraphs.map((p) => ({ ...p }));
      const restoredSettings = { ...entry.settings };
      setTitle(entry.title);
      setParagraphs(restoredParagraphs);
      setSettings(restoredSettings);
      void synthesizeAudio(entry.title, restoredParagraphs, restoredSettings);
    },
    [synthesizeAudio],
  );

  const handleDeleteHistoryEntry = useCallback(
    (id: string) => {
      setHistory((prev) => prev.filter((item) => item.id !== id));
      showToast("Riwayat dihapus.");
    },
    [showToast],
  );

  const handleClearAllHistory = useCallback(() => {
    setHistory([]);
    showToast("Semua riwayat telah dihapus.");
  }, [showToast]);

  const handleUpdateDailyLimit = useCallback(
    (newLimit: number) => {
      setQuotaRecord((prev) => ({ ...prev, dailyLimitPerModel: newLimit }));
      showToast(`Batas harian diatur ke ${newLimit} permintaan/model.`);
    },
    [showToast],
  );

  const handleResetTodayQuota = useCallback(() => {
    setQuotaRecord((prev) => createEmptyQuotaRecord(prev.dailyLimitPerModel));
    showToast("Hitungan kuota lokal hari ini direset.");
  }, [showToast]);

  // Desktop keyboard shortcuts: Ctrl/Cmd + Enter to generate, Space to toggle play/pause
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        if (canGenerate && audioSession.status !== "generating") {
          e.preventDefault();
          handleGenerateCurrent();
        }
        return;
      }

      if (e.code === "Space" && audioSession.status === "ready") {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable =
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          tag === "button" ||
          target?.isContentEditable;
        if (!isEditable) {
          e.preventDefault();
          handleTogglePlay();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [audioSession.status, canGenerate, handleGenerateCurrent, handleTogglePlay]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onGenerate={handleGenerateCurrent}
        isGenerating={audioSession.status === "generating"}
        canGenerate={canGenerate}
        historyCount={history.length}
      />

      <main className="flex-1">
        {activeView === "studio" ? (
          <StudioView
            title={title}
            paragraphs={paragraphs}
            settings={settings}
            audioSession={audioSession}
            isPlaying={isPlaying}
            currentTime={currentTime}
            activeParagraphId={activeParagraphId}
            isStale={isStale}
            onChangeTitle={setTitle}
            onUpdateParagraph={handleUpdateParagraph}
            onAddParagraph={handleAddParagraph}
            onRemoveParagraph={handleRemoveParagraph}
            onMoveParagraph={handleMoveParagraph}
            onClearScript={handleClearScript}
            onLoadSample={handleLoadSample}
            onChangeSettings={handleChangeSettings}
            onGenerate={handleGenerateCurrent}
            onTogglePlay={handleTogglePlay}
            onRestart={handleRestart}
            onSeek={handleSeek}
            onDownload={handleDownload}
            quotaRecord={quotaRecord}
            quotaSnapshot={quotaSnapshot}
            onUpdateDailyLimit={handleUpdateDailyLimit}
            onResetTodayQuota={handleResetTodayQuota}
          />
        ) : activeView === "history" ? (
          <HistoryView
            entries={history}
            onLoadEntry={handleLoadHistoryEntry}
            onRegenerateEntry={handleRegenerateHistoryEntry}
            onDeleteEntry={handleDeleteHistoryEntry}
            onClearAll={handleClearAllHistory}
            onGoToStudio={() => setActiveView("studio")}
          />
        ) : (
          <GuideView onGoToStudio={() => setActiveView("studio")} />
        )}
      </main>

      <footer className="border-t border-hairline bg-canvas">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-5 py-5 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Ruang Baca — Studio narasi pengajar berbahasa Indonesia</span>
            <span aria-hidden="true">·</span>
            <span>Riwayat lokal di browser</span>
          </div>
          <div className="flex items-center gap-3">
            <DesktopInstallButton variant="subtle" label="Instal Aplikasi Desktop" />
          </div>
        </div>
      </footer>

      <OfflineBanner />

      {/* Shared HTML5 audio element */}
      <audio
        ref={audioRef}
        src={audioSession.audioUrl ?? undefined}
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(audioSession.durationSeconds);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
      />

      {/* Polite transient toast */}
      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="panel-enter fixed bottom-6 left-1/2 z-50 inline-flex -translate-x-1/2 items-center gap-2 rounded-xl border border-hairline bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          <Check className="h-4 w-4 text-accent-soft" aria-hidden="true" />
          <span className="whitespace-nowrap">{toastMessage}</span>
        </div>
      ) : null}
    </div>
  );
}
