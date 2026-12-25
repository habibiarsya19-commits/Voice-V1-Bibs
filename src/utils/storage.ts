import {
  DEFAULT_PARAGRAPHS,
  DEFAULT_SETTINGS,
  DEFAULT_TITLE,
  type DailyQuotaRecord,
  type HistoryEntry,
  type ScriptParagraph,
  type SynthesisMode,
  type TempoId,
  type VoiceId,
  type VoiceSettings,
} from "../types";

const HISTORY_KEY = "ruang_baca_history_v1";
const DRAFT_KEY = "ruang_baca_draft_v1";
const QUOTA_KEY = "ruang_baca_quota_v1";
const MAX_HISTORY_ITEMS = 40;
export const DEFAULT_DAILY_LIMIT = 10;

export interface DraftState {
  title: string;
  paragraphs: ScriptParagraph[];
  settings: VoiceSettings;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isValidVoiceId(val: unknown): val is VoiceId {
  return val === "aris" || val === "bima" || val === "raka";
}

function isValidTempoId(val: unknown): val is TempoId {
  return val === "slow" || val === "medium" || val === "fast";
}

function sanitizeParagraphs(input: unknown): ScriptParagraph[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_PARAGRAPHS.map((p) => ({ ...p }));
  }

  const parsed = input
    .map((item, idx) => {
      if (typeof item === "object" && item !== null) {
        const obj = item as { id?: unknown; text?: unknown };
        return {
          id: typeof obj.id === "string" && obj.id.trim() ? obj.id : `p-${Date.now()}-${idx}`,
          text: typeof obj.text === "string" ? obj.text : "",
        };
      }
      return null;
    })
    .filter((item): item is ScriptParagraph => item !== null);

  return parsed.length > 0 ? parsed : DEFAULT_PARAGRAPHS.map((p) => ({ ...p }));
}

function sanitizeSettings(input: unknown): VoiceSettings {
  if (typeof input !== "object" || input === null) {
    return { ...DEFAULT_SETTINGS };
  }
  const obj = input as Partial<VoiceSettings>;
  const pause =
    typeof obj.pauseSeconds === "number" && Number.isFinite(obj.pauseSeconds)
      ? Math.max(0, Math.min(3, Math.round(obj.pauseSeconds * 10) / 10))
      : DEFAULT_SETTINGS.pauseSeconds;

  return {
    voiceId: isValidVoiceId(obj.voiceId) ? obj.voiceId : DEFAULT_SETTINGS.voiceId,
    tempo: isValidTempoId(obj.tempo) ? obj.tempo : DEFAULT_SETTINGS.tempo,
    pauseSeconds: pause,
    styleNote: typeof obj.styleNote === "string" ? obj.styleNote : DEFAULT_SETTINGS.styleNote,
    synthesisMode: obj.synthesisMode === "exact" ? "exact" : "smart",
  };
}

export function loadDraft(): DraftState {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) {
      return {
        title: DEFAULT_TITLE,
        paragraphs: DEFAULT_PARAGRAPHS.map((p) => ({ ...p })),
        settings: { ...DEFAULT_SETTINGS },
      };
    }
    const parsed = JSON.parse(raw) as Partial<DraftState>;
    return {
      title: typeof parsed.title === "string" ? parsed.title : DEFAULT_TITLE,
      paragraphs: sanitizeParagraphs(parsed.paragraphs),
      settings: sanitizeSettings(parsed.settings),
    };
  } catch {
    return {
      title: DEFAULT_TITLE,
      paragraphs: DEFAULT_PARAGRAPHS.map((p) => ({ ...p })),
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

export function saveDraft(draft: DraftState): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((item): HistoryEntry | null => {
        if (typeof item !== "object" || item === null) return null;
        const entry = item as Partial<HistoryEntry>;
        if (typeof entry.id !== "string" || typeof entry.createdAt !== "string") return null;
        return {
          id: entry.id,
          title: typeof entry.title === "string" && entry.title.trim() ? entry.title : "Naskah Tanpa Judul",
          paragraphs: sanitizeParagraphs(entry.paragraphs),
          settings: sanitizeSettings(entry.settings),
          createdAt: entry.createdAt,
          durationSeconds:
            typeof entry.durationSeconds === "number" && Number.isFinite(entry.durationSeconds)
              ? entry.durationSeconds
              : 0,
          voiceLabel: typeof entry.voiceLabel === "string" ? entry.voiceLabel : "Aris — Tenang & Berwibawa",
          totalTokens: typeof entry.totalTokens === "number" ? entry.totalTokens : undefined,
          requestsUsed: typeof entry.requestsUsed === "number" ? entry.requestsUsed : undefined,
        };
      })
      .filter((item): item is HistoryEntry => item !== null)
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function createEmptyQuotaRecord(dailyLimitPerModel = DEFAULT_DAILY_LIMIT): DailyQuotaRecord {
  return {
    dateKey: getTodayKey(),
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    requestsByModel: {},
    dailyLimitPerModel,
  };
}

export function loadQuotaRecord(): DailyQuotaRecord {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(QUOTA_KEY);
    if (!raw) return createEmptyQuotaRecord();
    const parsed = JSON.parse(raw) as Partial<DailyQuotaRecord>;
    const limit =
      typeof parsed.dailyLimitPerModel === "number" &&
      Number.isFinite(parsed.dailyLimitPerModel) &&
      parsed.dailyLimitPerModel >= 1
        ? Math.min(10000, Math.round(parsed.dailyLimitPerModel))
        : DEFAULT_DAILY_LIMIT;

    // Auto-reset counters on a new day while preserving user's custom limit
    if (parsed.dateKey !== today) {
      return createEmptyQuotaRecord(limit);
    }

    const reqMap: Record<string, number> = {};
    if (parsed.requestsByModel && typeof parsed.requestsByModel === "object") {
      for (const [k, v] of Object.entries(parsed.requestsByModel)) {
        if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
          reqMap[k] = Math.round(v);
        }
      }
    }

    return {
      dateKey: today,
      totalInputTokens:
        typeof parsed.totalInputTokens === "number" && Number.isFinite(parsed.totalInputTokens)
          ? Math.max(0, Math.round(parsed.totalInputTokens))
          : 0,
      totalOutputTokens:
        typeof parsed.totalOutputTokens === "number" && Number.isFinite(parsed.totalOutputTokens)
          ? Math.max(0, Math.round(parsed.totalOutputTokens))
          : 0,
      totalTokens:
        typeof parsed.totalTokens === "number" && Number.isFinite(parsed.totalTokens)
          ? Math.max(0, Math.round(parsed.totalTokens))
          : 0,
      requestsByModel: reqMap,
      dailyLimitPerModel: limit,
    };
  } catch {
    return createEmptyQuotaRecord();
  }
}

export function saveQuotaRecord(record: DailyQuotaRecord): void {
  try {
    localStorage.setItem(QUOTA_KEY, JSON.stringify(record));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function buildSignature(paragraphs: ScriptParagraph[], settings: VoiceSettings): string {
  const normalizedParagraphs = paragraphs.map((p) => p.text.trim()).filter(Boolean);
  return JSON.stringify({
    paragraphs: normalizedParagraphs,
    voiceId: settings.voiceId,
    tempo: settings.tempo,
    pauseSeconds: settings.pauseSeconds,
    styleNote: settings.styleNote.trim(),
    synthesisMode: settings.synthesisMode,
  });
}

export function countWords(paragraphs: ScriptParagraph[]): number {
  const combined = paragraphs.map((p) => p.text.trim()).join(" ").trim();
  if (!combined) return 0;
  return combined.split(/\s+/).length;
}

export function estimateDurationSeconds(
  paragraphs: ScriptParagraph[],
  wordsPerSecond: number,
  pauseSeconds: number,
): number {
  const nonEmpty = paragraphs.filter((p) => p.text.trim().length > 0);
  if (nonEmpty.length === 0) return 0;
  const words = countWords(nonEmpty);
  const speechSec = words / wordsPerSecond;
  const totalPauseSec = Math.max(0, nonEmpty.length - 1) * pauseSeconds;
  return Math.max(1, Math.round(speechSec + totalPauseSec));
}

export function estimateScriptTokens(
  paragraphs: ScriptParagraph[],
  styleNote: string,
  estDurationSec: number,
  synthesisMode: SynthesisMode,
): { inputTokens: number; outputTokens: number; totalTokens: number; requestsCount: number } {
  const nonEmpty = paragraphs.filter((p) => p.text.trim().length > 0);
  if (nonEmpty.length === 0) {
    return { inputTokens: 0, outputTokens: 0, totalTokens: 0, requestsCount: 0 };
  }

  const baseStyleChars = 280 + styleNote.trim().length;
  const requestsCount = synthesisMode === "exact" ? nonEmpty.length : 1;
  const scriptChars = nonEmpty.reduce((sum, p) => sum + p.text.trim().length, 0);

  // In exact mode, style guidance is sent with each paragraph request
  const totalInputChars = scriptChars + baseStyleChars * requestsCount;
  const inputTokens = Math.max(1, Math.ceil(totalInputChars / 4));
  // Gemini TTS audio output averages ~25 tokens per second of generated speech
  const speechOnlySec = Math.max(
    1,
    estDurationSec - (nonEmpty.length - 1) * (synthesisMode === "exact" ? 0.5 : 0),
  );
  const outputTokens = Math.max(1, Math.round(speechOnlySec * 25));

  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    requestsCount,
  };
}

export function formatTimeClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const total = Math.floor(safe);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatNumberId(num: number): string {
  return new Intl.NumberFormat("id-ID").format(Math.max(0, Math.round(num)));
}

export function formatDecimalId(num: number): string {
  return num.toFixed(1).replace(".", ",");
}

export function formatDateId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatCooldownRemaining(cooldownUntil: number | null): string {
  if (!cooldownUntil) return "";
  const diffMs = cooldownUntil - Date.now();
  if (diffMs <= 0) return "";
  const totalMins = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0 && mins > 0) return `${hours} jam ${mins} mnt`;
  if (hours > 0) return `${hours} jam`;
  return `${mins} mnt`;
}

export function formatModelShortName(modelId: string): string {
  if (modelId.includes("flash-lite-tts")) return "Flash Lite TTS";
  if (modelId.includes("flash-tts")) return "Flash TTS";
  return modelId;
}

export function slugifyFilename(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 48);
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `${clean || "narasi-ruang-baca"}-${dateStamp}.wav`;
}

export function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}
