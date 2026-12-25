export type ViewId = "studio" | "history" | "guide";

export type VoiceId = "aris" | "bima" | "raka";

export type TempoId = "slow" | "medium" | "fast";

export type SynthesisMode = "smart" | "exact";

export interface ScriptParagraph {
  id: string;
  text: string;
}

export interface VoiceSettings {
  voiceId: VoiceId;
  tempo: TempoId;
  pauseSeconds: number;
  styleNote: string;
  synthesisMode: SynthesisMode;
}

export interface VoiceProfile {
  id: VoiceId;
  name: string;
  character: string;
  description: string;
}

export interface TempoOption {
  id: TempoId;
  label: string;
  caption: string;
  wordsPerSecond: number;
}

export interface SegmentBound {
  index: number;
  paragraphId: string;
  startSec: number;
  endSec: number;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requestsUsed: number;
  modelUsed: string;
  cached: boolean;
  isEstimate: boolean;
}

export interface ModelQuotaStatus {
  model: string;
  label: string;
  isExhausted: boolean;
  cooldownUntil: number | null;
  serverRequestsToday: number;
  dailyLimitHint: number;
}

export interface QuotaSnapshot {
  dateKey: string;
  models: ModelQuotaStatus[];
}

export interface DailyQuotaRecord {
  dateKey: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  requestsByModel: Record<string, number>;
  dailyLimitPerModel: number;
}

export interface AudioSession {
  status: "idle" | "generating" | "ready" | "error";
  audioUrl: string | null;
  mimeType: string;
  sampleRate: number;
  durationSeconds: number;
  peaks: number[];
  segmentBounds: SegmentBound[];
  generatedSignature: string | null;
  voiceLabel: string;
  tempo: TempoId;
  pauseSeconds: number;
  errorMessage: string | null;
  progressText: string;
  usage: TokenUsage | null;
}

export interface HistoryEntry {
  id: string;
  title: string;
  paragraphs: ScriptParagraph[];
  settings: VoiceSettings;
  createdAt: string;
  durationSeconds: number;
  voiceLabel: string;
  totalTokens?: number;
  requestsUsed?: number;
}

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: "aris",
    name: "Aris",
    character: "Tenang & Berwibawa",
    description: "Intonasi mantap dan stabil untuk teori maupun penjelasan keselamatan.",
  },
  {
    id: "bima",
    name: "Bima",
    character: "Jelas & Terstruktur",
    description: "Artikulasi tegas dan rapi untuk instruksi langkah demi langkah.",
  },
  {
    id: "raka",
    name: "Raka",
    character: "Ramah & Komunikatif",
    description: "Nada hangat dan bersahabat untuk pengantar kelas atau materi ringkas.",
  },
];

export const TEMPO_OPTIONS: TempoOption[] = [
  {
    id: "slow",
    label: "Lambat",
    caption: "Sangat lega untuk istilah baru",
    wordsPerSecond: 1.75,
  },
  {
    id: "medium",
    label: "Sedang",
    caption: "Ritme pengajar seimbang",
    wordsPerSecond: 2.25,
  },
  {
    id: "fast",
    label: "Cepat",
    caption: "Ringkas untuk ulasan materi",
    wordsPerSecond: 2.8,
  },
];

export const DEFAULT_TITLE = "Keselamatan Perakitan Perangkat Keras";

export const DEFAULT_PARAGRAPHS: ScriptParagraph[] = [
  {
    id: "p-1",
    text: "Ketiga, gunakan power supply berkualitas untuk membantu menjaga kestabilan daya.",
  },
  {
    id: "p-2",
    text: "Keempat, hindari cairan dan lepaskan listrik statis dari tubuh sebelum menyentuh komponen.",
  },
];

export const DEFAULT_SETTINGS: VoiceSettings = {
  voiceId: "aris",
  tempo: "medium",
  pauseSeconds: 0.8,
  styleNote: "Tenang, jelas, artikulasi mantap, dan profesional seperti pengajar.",
  synthesisMode: "smart",
};

export const SAMPLE_SCRIPTS: Array<{
  id: string;
  label: string;
  title: string;
  paragraphs: ScriptParagraph[];
}> = [
  {
    id: "hardware-safety",
    label: "Keselamatan Daya & Komponen",
    title: DEFAULT_TITLE,
    paragraphs: DEFAULT_PARAGRAPHS,
  },
  {
    id: "lab-intro",
    label: "Pengantar Praktikum",
    title: "Persiapan Ruang Praktikum",
    paragraphs: [
      {
        id: "lab-1",
        text: "Selamat pagi rekan-rekan sekalian. Sebelum kita memulai praktikum hari ini, pastikan meja kerja dalam keadaan bersih, kering, dan bebas dari benda logam yang tidak diperlukan.",
      },
      {
        id: "lab-2",
        text: "Periksa kembali kelengkapan alat ukur dan catat setiap pengamatan secara sistematis agar proses analisis data dapat berjalan lancar.",
      },
    ],
  },
  {
    id: "summary-closing",
    label: "Penutup Materi",
    title: "Ringkasan Sesi Pembelajaran",
    paragraphs: [
      {
        id: "sum-1",
        text: "Sebagai rangkuman, kestabilan sistem komputer sangat bergantung pada kualitas sumber daya dan ketelitian kita dalam menangani komponen elektronik.",
      },
      {
        id: "sum-2",
        text: "Silakan pelajari kembali catatan hari ini, dan kita akan lanjutkan pembahasan pada pertemuan berikutnya.",
      },
    ],
  },
];
