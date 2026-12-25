import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAMPLE_RATE = 24000;
const CHANNELS = 1;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
const MAX_PARAGRAPHS = 20;
const MAX_PARAGRAPH_CHARS = 1500;
const MAX_TOTAL_CHARS = 10000;
const MAX_STYLE_NOTE_CHARS = 240;
const MAX_CACHE_ENTRIES = 20;

const PRIMARY_TTS_MODEL = "gemini-3.8-flash-lite-tts";
const FALLBACK_TTS_MODEL = "gemini-3.8-flash-tts";
const DEFAULT_FREE_TIER_DAILY_LIMIT = 10;

// Track temporary cooldown & daily usage per model on the server
const modelCooldownUntil = new Map<string, number>();
let serverUsageDate = new Date().toISOString().slice(0, 10);
const serverRequestsToday = new Map<string, number>();

function ensureServerUsageDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== serverUsageDate) {
    serverUsageDate = today;
    serverRequestsToday.clear();
  }
}

function recordServerRequest(model: string) {
  ensureServerUsageDate();
  serverRequestsToday.set(model, (serverRequestsToday.get(model) ?? 0) + 1);
}

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const VOICE_MAP: Record<string, { geminiVoice: string; label: string; styleBase: string }> = {
  aris: {
    geminiVoice: "Charon",
    label: "Aris — Tenang & Berwibawa",
    styleBase:
      "Suara pria dewasa berbahasa Indonesia yang tenang, jernih, mantap, dan berwibawa seperti pengajar atau dosen profesional yang menjelaskan materi penting secara runtut.",
  },
  bima: {
    geminiVoice: "Fenrir",
    label: "Bima — Jelas & Terstruktur",
    styleBase:
      "Suara pria dewasa berbahasa Indonesia yang tegas, jelas, artikulatif, dan terstruktur seperti instruktur teknis profesional yang menekankan poin dan langkah keselamatan secara rapi.",
  },
  raka: {
    geminiVoice: "Puck",
    label: "Raka — Ramah & Komunikatif",
    styleBase:
      "Suara pria dewasa berbahasa Indonesia yang hangat, ramah, komunikatif, dan tetap tenang profesional seperti mentor kelas yang mudah dipahami.",
  },
};

const TEMPO_MAP: Record<string, string> = {
  slow: "Gunakan tempo lambat dan tenang dengan artikulasi sangat jelas serta jeda napas yang lapang di setiap koma dan titik.",
  medium: "Gunakan tempo sedang yang seimbang, tidak tergesa-gesa, stabil, jelas, dan nyaman diikuti oleh peserta belajar.",
  fast: "Gunakan tempo sedikit lebih cepat namun tetap tenang, terkendali, profesional, dan setiap suku kata terdengar utuh.",
};

interface SynthesizeBody {
  paragraphs?: Array<{ id?: string; text?: string }>;
  voiceId?: string;
  tempo?: string;
  pauseSeconds?: number;
  styleNote?: string;
  synthesisMode?: string;
}

interface SegmentBound {
  index: number;
  paragraphId: string;
  startSec: number;
  endSec: number;
}

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requestsUsed: number;
  modelUsed: string;
  cached: boolean;
  isEstimate: boolean;
}

interface SynthesizeResponsePayload {
  audioBase64: string;
  mimeType: string;
  sampleRate: number;
  durationSeconds: number;
  peaks: number[];
  segmentBounds: SegmentBound[];
  voiceId: string;
  voiceLabel: string;
  tempo: string;
  pauseSeconds: number;
  synthesisMode: "smart" | "exact";
  usage: TokenUsage;
  cached?: boolean;
}

// Simple in-memory LRU cache to avoid spending quota on identical repeats
const audioCache = new Map<string, SynthesizeResponsePayload>();

function getCachedAudio(key: string): SynthesizeResponsePayload | null {
  const existing = audioCache.get(key);
  if (!existing) return null;
  audioCache.delete(key);
  audioCache.set(key, existing);
  return {
    ...existing,
    cached: true,
    usage: {
      ...existing.usage,
      requestsUsed: 0,
      cached: true,
    },
  };
}

function setCachedAudio(key: string, payload: SynthesizeResponsePayload): void {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  }
  audioCache.set(key, payload);
  if (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
  }
}

function isWavBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 44 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WAVE"
  );
}

function extractPcmFromBuffer(raw: Buffer): { pcm: Buffer; sampleRate: number } {
  if (!isWavBuffer(raw)) {
    const evenLength = raw.length - (raw.length % 2);
    return { pcm: raw.subarray(0, evenLength), sampleRate: SAMPLE_RATE };
  }

  let sampleRate = SAMPLE_RATE;
  let offset = 12;
  let pcmChunk: Buffer | null = null;

  while (offset + 8 <= raw.length) {
    const chunkId = raw.toString("ascii", offset, offset + 4);
    const chunkSize = raw.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + chunkSize, raw.length);

    if (chunkId === "fmt " && chunkSize >= 16 && dataStart + 12 <= raw.length) {
      sampleRate = raw.readUInt32LE(dataStart + 4);
    } else if (chunkId === "data") {
      pcmChunk = raw.subarray(dataStart, dataEnd);
      break;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  const finalPcm = pcmChunk ?? raw.subarray(44);
  const evenLength = finalPcm.length - (finalPcm.length % 2);
  return { pcm: finalPcm.subarray(0, evenLength), sampleRate };
}

function wrapPcmInWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * CHANNELS * BYTES_PER_SAMPLE;
  const blockAlign = CHANNELS * BYTES_PER_SAMPLE;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM linear
  header.writeUInt16LE(CHANNELS, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(BITS_PER_SAMPLE, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function computeWaveformPeaks(pcm: Buffer, barCount: number): number[] {
  const totalSamples = Math.floor(pcm.length / 2);
  if (totalSamples === 0 || barCount <= 0) {
    return Array.from({ length: barCount }, () => 0.12);
  }

  const samplesPerBar = Math.max(1, Math.floor(totalSamples / barCount));
  const rawPeaks: number[] = [];
  let maxPeak = 0;

  for (let i = 0; i < barCount; i++) {
    const startSample = i * samplesPerBar;
    const endSample = i === barCount - 1 ? totalSamples : Math.min(totalSamples, startSample + samplesPerBar);
    let sumSquares = 0;
    let count = 0;

    const step = Math.max(1, Math.floor((endSample - startSample) / 180));
    for (let s = startSample; s < endSample; s += step) {
      const sample = pcm.readInt16LE(s * 2) / 32768;
      sumSquares += sample * sample;
      count++;
    }

    const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
    rawPeaks.push(rms);
    if (rms > maxPeak) {
      maxPeak = rms;
    }
  }

  if (maxPeak <= 0.0001) {
    return rawPeaks.map(() => 0.08);
  }

  return rawPeaks.map((value) => {
    const normalized = value / maxPeak;
    return Number(Math.max(0.08, Math.min(1, Math.pow(normalized, 0.78))).toFixed(3));
  });
}

function buildProportionalBounds(
  paragraphs: Array<{ id: string; text: string }>,
  totalDurationSec: number,
  pauseSeconds: number,
): SegmentBound[] {
  if (paragraphs.length === 0) return [];
  if (paragraphs.length === 1) {
    return [{ index: 0, paragraphId: paragraphs[0].id, startSec: 0, endSec: totalDurationSec }];
  }

  const weights = paragraphs.map((p) => Math.max(1, p.text.trim().length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const gapCount = paragraphs.length - 1;
  const effectivePauseTotal = Math.min(gapCount * pauseSeconds, totalDurationSec * 0.35);
  const perGap = gapCount > 0 ? effectivePauseTotal / gapCount : 0;
  const speechDuration = Math.max(0.1, totalDurationSec - effectivePauseTotal);

  const bounds: SegmentBound[] = [];
  let cursor = 0;

  for (let i = 0; i < paragraphs.length; i++) {
    const segDur = (weights[i] / totalWeight) * speechDuration;
    const startSec = Number(cursor.toFixed(3));
    const endSec = i === paragraphs.length - 1 ? totalDurationSec : Number((cursor + segDur).toFixed(3));
    bounds.push({
      index: i,
      paragraphId: paragraphs[i].id,
      startSec,
      endSec,
    });
    cursor += segDur + perGap;
  }

  return bounds;
}

function getStatusCode(error: unknown): number {
  if (typeof error === "object" && error !== null) {
    const maybeErr = error as { status?: number; code?: number; statusCode?: number };
    const code = maybeErr.status ?? maybeErr.statusCode ?? maybeErr.code;
    if (typeof code === "number") {
      return code;
    }
  }
  return 0;
}

function getErrorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isDailyQuotaError(error: unknown): boolean {
  const msg = getErrorText(error).toLowerCase();
  return msg.includes("per day") || msg.includes("daily") || /retry in \d+h/i.test(msg);
}

function parseRetryDurationMs(error: unknown): number {
  const msg = getErrorText(error);
  const match = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
  if (!match) return 15 * 60 * 1000;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
  return totalMs > 0 ? Math.min(totalMs, 24 * 3600 * 1000) : 15 * 60 * 1000;
}

function formatRetryId(error: unknown): string {
  const msg = getErrorText(error);
  const match = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
  if (!match) return "";
  const parts: string[] = [];
  if (match[1]) parts.push(`${match[1]} jam`);
  if (match[2]) parts.push(`${match[2]} menit`);
  if (parts.length === 0 && match[3]) parts.push(`${match[3]} detik`);
  return parts.join(" ");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildQuotaSnapshot() {
  ensureServerUsageDate();
  const now = Date.now();
  const models = [
    { model: PRIMARY_TTS_MODEL, label: "Flash Lite TTS" },
    { model: FALLBACK_TTS_MODEL, label: "Flash TTS" },
  ].map(({ model, label }) => {
    const until = modelCooldownUntil.get(model) ?? 0;
    const isExhausted = until > now;
    return {
      model,
      label,
      isExhausted,
      cooldownUntil: isExhausted ? until : null,
      serverRequestsToday: serverRequestsToday.get(model) ?? 0,
      dailyLimitHint: DEFAULT_FREE_TIER_DAILY_LIMIT,
    };
  });

  return {
    dateKey: serverUsageDate,
    models,
  };
}

interface RawModelUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  isEstimate: boolean;
}

function extractUsage(
  rawUsage: { total_input_tokens?: number; total_output_tokens?: number; total_tokens?: number } | undefined,
  textLength: number,
  durationSec: number,
): RawModelUsage {
  const hasRealInput = typeof rawUsage?.total_input_tokens === "number" && rawUsage.total_input_tokens >= 0;
  const hasRealOutput = typeof rawUsage?.total_output_tokens === "number" && rawUsage.total_output_tokens >= 0;
  const hasRealTotal = typeof rawUsage?.total_tokens === "number" && rawUsage.total_tokens >= 0;

  if (hasRealInput || hasRealOutput || hasRealTotal) {
    const inputTokens = rawUsage?.total_input_tokens ?? 0;
    const outputTokens = rawUsage?.total_output_tokens ?? 0;
    const totalTokens = rawUsage?.total_tokens ?? inputTokens + outputTokens;
    return {
      inputTokens,
      outputTokens,
      totalTokens,
      isEstimate: false,
    };
  }

  // Fallback estimate if the upstream audio response omits usage metadata
  const estInput = Math.max(1, Math.ceil(textLength / 4));
  const estOutput = Math.max(1, Math.round(durationSec * 25));
  return {
    inputTokens: estInput,
    outputTokens: estOutput,
    totalTokens: estInput + estOutput,
    isEstimate: true,
  };
}

async function callTtsModel(
  model: string,
  text: string,
  voiceName: string,
  styleInstruction: string,
  preferRawPcm: boolean,
): Promise<{
  audioBytes: Buffer;
  mimeType: string;
  modelUsed: string;
  rawUsage?: { total_input_tokens?: number; total_output_tokens?: number; total_tokens?: number };
}> {
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model,
        input: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style: styleInstruction,
              },
            ],
          },
        ],
        response_format: preferRawPcm
          ? { type: "audio", mime_type: "audio/l16", sample_rate: SAMPLE_RATE }
          : { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: "id-ID",
              voice: voiceName,
            },
          ],
        },
        store: false,
      });

      const outputAudio = interaction.output_audio;
      if (!outputAudio?.data) {
        throw new Error("EMPTY_AUDIO_RESPONSE");
      }

      recordServerRequest(model);

      return {
        audioBytes: Buffer.from(outputAudio.data, "base64"),
        mimeType: outputAudio.mime_type || (preferRawPcm ? "audio/l16" : "audio/wav"),
        modelUsed: model,
        rawUsage: interaction.usage,
      };
    } catch (error) {
      lastError = error;
      const status = getStatusCode(error);

      if (status === 429 && isDailyQuotaError(error)) {
        modelCooldownUntil.set(model, Date.now() + parseRetryDurationMs(error));
        throw error;
      }

      const isRetryable = status === 500 || status === 503 || status === 504;
      if (!isRetryable || attempt === maxAttempts) {
        break;
      }
      await sleep(700 * attempt);
    }
  }

  throw lastError;
}

async function synthesizeWithFallback(
  text: string,
  voiceName: string,
  styleInstruction: string,
  preferRawPcm: boolean,
): Promise<{
  audioBytes: Buffer;
  mimeType: string;
  modelUsed: string;
  rawUsage?: { total_input_tokens?: number; total_output_tokens?: number; total_tokens?: number };
}> {
  const now = Date.now();
  const orderedModels = [PRIMARY_TTS_MODEL, FALLBACK_TTS_MODEL].filter((model) => {
    const until = modelCooldownUntil.get(model) ?? 0;
    return now >= until;
  });

  const candidates = orderedModels.length > 0 ? orderedModels : [FALLBACK_TTS_MODEL, PRIMARY_TTS_MODEL];

  let lastError: unknown;
  for (const model of candidates) {
    try {
      return await callTtsModel(model, text, voiceName, styleInstruction, preferRawPcm);
    } catch (error) {
      lastError = error;
      const status = getStatusCode(error);
      if (status === 429 || status === 404) {
        console.warn(`Model ${model} gagal (${status}), mencoba model cadangan...`);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

function mapErrorToResponse(error: unknown): { status: number; message: string } {
  const rawMessage = getErrorText(error);
  const code = getStatusCode(error);

  if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED") || code === 403) {
    return {
      status: 403,
      message:
        "Kunci API layanan suara tidak valid atau belum memiliki izin. Silakan periksa kembali di panel Settings > Secrets.",
    };
  }

  if (rawMessage.includes("RESOURCE_EXHAUSTED") || rawMessage.includes("Rate limit") || code === 429) {
    const waitHint = formatRetryId(error);
    if (isDailyQuotaError(error)) {
      return {
        status: 429,
        message: waitHint
          ? `Kuota harian layanan suara Free Tier sudah habis (reset sekitar ${waitHint}). Anda dapat menggunakan kunci API berbayar di Settings > Secrets agar kuota lebih besar.`
          : "Kuota harian layanan suara Free Tier sudah habis. Anda dapat menggunakan kunci API berbayar di Settings > Secrets agar kuota lebih besar.",
      };
    }
    return {
      status: 429,
      message:
        "Permintaan suara sedang terlalu padat. Tunggu sekitar satu menit lalu coba kembali.",
    };
  }

  if (rawMessage.includes("EMPTY_AUDIO_RESPONSE")) {
    return {
      status: 502,
      message: "Layanan suara tidak mengembalikan data audio untuk naskah tersebut. Silakan coba lagi.",
    };
  }

  return {
    status: 502,
    message: "Terjadi kendala saat memproses audio dari layanan suara. Silakan coba lagi dalam beberapa saat.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "256kb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get("/api/tts/quota", (_req: Request, res: Response) => {
    res.json(buildQuotaSnapshot());
  });

  app.post("/api/tts/synthesize", async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          "Kunci API layanan suara belum tersedia. Silakan atur GEMINI_API_KEY pada panel Settings > Secrets.",
      });
      return;
    }

    const body = (req.body ?? {}) as SynthesizeBody;
    const rawParagraphs = Array.isArray(body.paragraphs) ? body.paragraphs : [];

    const cleanedParagraphs = rawParagraphs
      .map((item, idx) => ({
        id: typeof item?.id === "string" && item.id.trim() ? item.id.trim() : `p-${idx + 1}`,
        text: typeof item?.text === "string" ? item.text.trim() : "",
      }))
      .filter((item) => item.text.length > 0);

    if (cleanedParagraphs.length === 0) {
      res.status(400).json({ error: "Naskah masih kosong. Tulis minimal satu paragraf untuk dibacakan." });
      return;
    }

    if (cleanedParagraphs.length > MAX_PARAGRAPHS) {
      res.status(400).json({ error: `Maksimal ${MAX_PARAGRAPHS} paragraf dalam satu kali pembuatan audio.` });
      return;
    }

    let totalChars = 0;
    for (const p of cleanedParagraphs) {
      if (p.text.length > MAX_PARAGRAPH_CHARS) {
        res.status(400).json({
          error: `Setiap paragraf maksimal ${MAX_PARAGRAPH_CHARS} karakter agar intonasi tetap stabil.`,
        });
        return;
      }
      totalChars += p.text.length;
    }

    if (totalChars > MAX_TOTAL_CHARS) {
      res.status(400).json({
        error: `Total panjang naskah maksimal ${MAX_TOTAL_CHARS} karakter dalam satu sesi.`,
      });
      return;
    }

    const voiceId = typeof body.voiceId === "string" && body.voiceId in VOICE_MAP ? body.voiceId : "aris";
    const tempo = typeof body.tempo === "string" && body.tempo in TEMPO_MAP ? body.tempo : "medium";
    const rawPause = typeof body.pauseSeconds === "number" && Number.isFinite(body.pauseSeconds) ? body.pauseSeconds : 0.8;
    const pauseSeconds = Math.max(0, Math.min(3, Math.round(rawPause * 10) / 10));
    const styleNote =
      typeof body.styleNote === "string" ? body.styleNote.trim().slice(0, MAX_STYLE_NOTE_CHARS) : "";
    const synthesisMode: "smart" | "exact" =
      body.synthesisMode === "exact" ? "exact" : "smart";

    const cacheKey = crypto
      .createHash("sha256")
      .update(
        JSON.stringify({
          texts: cleanedParagraphs.map((p) => p.text),
          voiceId,
          tempo,
          pauseSeconds,
          styleNote,
          synthesisMode,
        }),
      )
      .digest("hex");

    const cached = getCachedAudio(cacheKey);
    if (cached) {
      const remappedBounds = cached.segmentBounds.map((b, idx) => ({
        ...b,
        paragraphId: cleanedParagraphs[idx]?.id ?? b.paragraphId,
      }));
      res.json({
        ...cached,
        segmentBounds: remappedBounds,
        quotaSnapshot: buildQuotaSnapshot(),
      });
      return;
    }

    const voiceProfile = VOICE_MAP[voiceId];
    const tempoGuidance = TEMPO_MAP[tempo];
    const pauseHint =
      cleanedParagraphs.length > 1 && synthesisMode === "smart"
        ? pauseSeconds <= 0.1
          ? "Lanjutkan antar paragraf secara alami tanpa jeda panjang."
          : `Beri jeda hening yang jelas sekitar ${pauseSeconds.toFixed(1).replace(".", ",")} detik di antara setiap paragraf.`
        : "";

    const styleInstruction = [
      "Bahasa Indonesia baku dan natural.",
      voiceProfile.styleBase,
      tempoGuidance,
      pauseHint,
      styleNote ? `Catatan arahan tambahan: ${styleNote}.` : "",
      "Bacakan teks persis sebagaimana tertulis tanpa menambahkan pengantar atau komentar.",
    ]
      .filter(Boolean)
      .join(" ");

    try {
      const useExactMultiStitch = synthesisMode === "exact" && cleanedParagraphs.length > 1;
      let payload: SynthesizeResponsePayload;

      if (!useExactMultiStitch) {
        const combinedText = cleanedParagraphs.map((p) => p.text).join("\n\n");
        const { audioBytes, modelUsed, rawUsage } = await synthesizeWithFallback(
          combinedText,
          voiceProfile.geminiVoice,
          styleInstruction,
          false,
        );

        const extracted = extractPcmFromBuffer(audioBytes);
        const wavBuffer = isWavBuffer(audioBytes)
          ? audioBytes
          : wrapPcmInWav(extracted.pcm, extracted.sampleRate);
        const durationSeconds = Number(
          (extracted.pcm.length / (extracted.sampleRate * BYTES_PER_SAMPLE)).toFixed(2),
        );
        const peaks = computeWaveformPeaks(extracted.pcm, 92);
        const segmentBounds = buildProportionalBounds(
          cleanedParagraphs,
          durationSeconds,
          pauseSeconds,
        );
        const usageStats = extractUsage(
          rawUsage,
          combinedText.length + styleInstruction.length,
          durationSeconds,
        );

        payload = {
          audioBase64: wavBuffer.toString("base64"),
          mimeType: "audio/wav",
          sampleRate: extracted.sampleRate,
          durationSeconds,
          peaks,
          segmentBounds,
          voiceId,
          voiceLabel: voiceProfile.label,
          tempo,
          pauseSeconds,
          synthesisMode,
          usage: {
            ...usageStats,
            requestsUsed: 1,
            modelUsed,
            cached: false,
          },
        };
      } else {
        const pcmParts: Buffer[] = [];
        const segmentBounds: SegmentBound[] = [];
        let detectedSampleRate = SAMPLE_RATE;
        let cursorSamples = 0;
        let totalInputTokens = 0;
        let totalOutputTokens = 0;
        let totalCombinedTokens = 0;
        let anyEstimate = false;
        let lastModelUsed = PRIMARY_TTS_MODEL;

        for (let i = 0; i < cleanedParagraphs.length; i++) {
          const para = cleanedParagraphs[i];
          const { audioBytes, modelUsed, rawUsage } = await synthesizeWithFallback(
            para.text,
            voiceProfile.geminiVoice,
            styleInstruction,
            true,
          );
          lastModelUsed = modelUsed;

          const extracted = extractPcmFromBuffer(audioBytes);
          if (i === 0 && extracted.sampleRate > 0) {
            detectedSampleRate = extracted.sampleRate;
          }

          const segSamples = Math.floor(extracted.pcm.length / 2);
          const segDur = segSamples / detectedSampleRate;
          const segUsage = extractUsage(
            rawUsage,
            para.text.length + styleInstruction.length,
            segDur,
          );
          totalInputTokens += segUsage.inputTokens;
          totalOutputTokens += segUsage.outputTokens;
          totalCombinedTokens += segUsage.totalTokens;
          if (segUsage.isEstimate) anyEstimate = true;

          const startSec = Number((cursorSamples / detectedSampleRate).toFixed(3));
          const endSec = Number(((cursorSamples + segSamples) / detectedSampleRate).toFixed(3));

          segmentBounds.push({
            index: i,
            paragraphId: para.id,
            startSec,
            endSec,
          });

          pcmParts.push(extracted.pcm);
          cursorSamples += segSamples;

          if (i < cleanedParagraphs.length - 1 && pauseSeconds > 0) {
            const silenceSamples = Math.round(pauseSeconds * detectedSampleRate);
            pcmParts.push(Buffer.alloc(silenceSamples * BYTES_PER_SAMPLE));
            cursorSamples += silenceSamples;
          }
        }

        const combinedPcm = pcmParts.length === 1 ? pcmParts[0] : Buffer.concat(pcmParts);
        const wavBuffer = wrapPcmInWav(combinedPcm, detectedSampleRate);
        const durationSeconds = Number(
          (combinedPcm.length / (detectedSampleRate * BYTES_PER_SAMPLE)).toFixed(2),
        );
        const peaks = computeWaveformPeaks(combinedPcm, 92);

        payload = {
          audioBase64: wavBuffer.toString("base64"),
          mimeType: "audio/wav",
          sampleRate: detectedSampleRate,
          durationSeconds,
          peaks,
          segmentBounds,
          voiceId,
          voiceLabel: voiceProfile.label,
          tempo,
          pauseSeconds,
          synthesisMode,
          usage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            totalTokens: totalCombinedTokens,
            requestsUsed: cleanedParagraphs.length,
            modelUsed: lastModelUsed,
            cached: false,
            isEstimate: anyEstimate,
          },
        };
      }

      setCachedAudio(cacheKey, payload);
      res.json({
        ...payload,
        quotaSnapshot: buildQuotaSnapshot(),
      });
    } catch (error) {
      console.error("TTS synthesis error:", error);
      const mapped = mapErrorToResponse(error);
      res.status(mapped.status).json({
        error: mapped.message,
        quotaSnapshot: buildQuotaSnapshot(),
      });
    }
  });

  const distDir = path.resolve(__dirname, "dist");
  const wantProd = process.env.NODE_ENV === "production" || process.argv.includes("--prod");
  const isProd = wantProd && fs.existsSync(distDir);

  if (wantProd && !fs.existsSync(distDir)) {
    console.warn("Folder dist/ belum tersedia. Jalankan 'npm run build' terlebih dahulu untuk mode produksi.");
  }

  if (isProd) {
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    // Pastikan HMR WebSocket dinonaktifkan di mode middleware/preview
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || "true";
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });

    // Hindari error WebSocket saat HMR dimatikan (fungsi updateStyle/CSS tetap berjalan)
    app.get("/@vite/client", async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            "await wsTransport.connect(handlers);",
            "return; /* HMR WebSocket dinonaktifkan */",
          )
          .replace(
            "await wsTransport.disconnect();",
            "return; /* HMR WebSocket dinonaktifkan */",
          )
          .replace(
            "wsTransport.send(data);",
            "return; /* HMR WebSocket dinonaktifkan */",
          );
        res.type("application/javascript").send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST?.trim() || "0.0.0.0";

  app.listen(port, host, () => {
    console.log("");
    console.log(`Ruang Baca aktif (${isProd ? "mode server produksi" : "mode pengembangan"})`);
    console.log(`  Lokal : http://localhost:${port}`);

    if (host === "0.0.0.0") {
      const interfaces = os.networkInterfaces();
      const lanAddresses: string[] = [];
      for (const entries of Object.values(interfaces)) {
        if (!entries) continue;
        for (const info of entries) {
          if (info.family === "IPv4" && !info.internal) {
            lanAddresses.push(info.address);
          }
        }
      }
      for (const ip of lanAddresses) {
        console.log(`  LAN   : http://${ip}:${port}`);
      }
    }

    if (!process.env.GEMINI_API_KEY) {
      console.log("");
      console.warn(
        "Peringatan: GEMINI_API_KEY belum diatur. Salin .env.example menjadi .env lalu isi kunci API Anda.",
      );
    }
    console.log("");
  });
}

startServer().catch((err) => {
  console.error("Gagal menjalankan server:", err);
  process.exit(1);
});
