import { useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import type { DailyQuotaRecord, QuotaSnapshot, TokenUsage } from "../types";
import {
  formatCooldownRemaining,
  formatModelShortName,
  formatNumberId,
} from "../utils/storage";

interface QuotaPanelProps {
  estimatedTokens: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    requestsCount: number;
  };
  lastUsage: TokenUsage | null;
  quotaRecord: DailyQuotaRecord;
  quotaSnapshot: QuotaSnapshot | null;
  onUpdateDailyLimit: (newLimit: number) => void;
  onResetToday: () => void;
}

const DEFAULT_MODELS = [
  { model: "gemini-3.8-flash-lite-tts", label: "Flash Lite TTS" },
  { model: "gemini-3.8-flash-tts", label: "Flash TTS" },
];

export function QuotaPanel({
  estimatedTokens,
  lastUsage,
  quotaRecord,
  quotaSnapshot,
  onUpdateDailyLimit,
  onResetToday,
}: QuotaPanelProps) {
  const [editingLimit, setEditingLimit] = useState(false);
  const [limitInput, setLimitInput] = useState(String(quotaRecord.dailyLimitPerModel));

  const limit = quotaRecord.dailyLimitPerModel;

  const modelRows = DEFAULT_MODELS.map((def) => {
    const serverInfo = quotaSnapshot?.models.find((m) => m.model === def.model);
    const localUsed = quotaRecord.requestsByModel[def.model] ?? 0;
    const serverUsed = serverInfo?.serverRequestsToday ?? 0;
    const used = Math.max(localUsed, serverUsed);
    const isExhausted = Boolean(serverInfo?.isExhausted) || used >= limit;
    const remaining = isExhausted ? 0 : Math.max(0, limit - used);
    const pct = Math.min(100, Math.round(((limit - remaining) / Math.max(1, limit)) * 100));
    const resetText = serverInfo?.isExhausted
      ? formatCooldownRemaining(serverInfo.cooldownUntil)
      : "";

    return {
      model: def.model,
      label: def.label,
      used,
      remaining,
      pct,
      isExhausted,
      resetText,
    };
  });

  const handleSaveLimit = () => {
    const parsed = Number.parseInt(limitInput, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      onUpdateDailyLimit(Math.min(10000, parsed));
    } else {
      setLimitInput(String(limit));
    }
    setEditingLimit(false);
  };

  return (
    <section
      aria-label="Kuota dan pemakaian token"
      className="card-hover rounded-2xl border border-hairline bg-paper p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Kuota & Token</h2>
        <button
          type="button"
          onClick={() => {
            setLimitInput(String(limit));
            setEditingLimit((prev) => !prev);
          }}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-ink-muted hover:bg-canvas hover:text-ink"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          {editingLimit ? "Tutup" : "Atur"}
        </button>
      </div>

      {/* Inline daily limit editor */}
      {editingLimit ? (
        <div className="panel-enter mt-3 rounded-xl border border-hairline bg-canvas p-3">
          <label
            htmlFor="daily-limit-input"
            className="block text-xs font-medium text-ink-muted"
          >
            Batas permintaan harian per model
          </label>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="daily-limit-input"
              type="number"
              min={1}
              max={10000}
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              className="w-24 rounded-lg border border-hairline bg-paper px-2.5 py-1.5 font-mono text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveLimit}
              className="btn-tactile rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() => {
                onResetToday();
                setEditingLimit(false);
              }}
              className="btn-tactile ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-ink-muted hover:text-warn"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-subtle">
            Free Tier bawaan memiliki batas 10 permintaan/hari. Naikkan angka ini jika Anda memakai
            kunci API berbayar.
          </p>
        </div>
      ) : null}

      {/* Live estimate for current script */}
      <div className="mt-4 border-t border-hairline pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-ink-muted">Estimasi naskah ini</span>
          <span className="font-mono text-sm font-medium tabular-nums text-ink">
            ~{formatNumberId(estimatedTokens.totalTokens)} token
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-subtle">
          <span className="font-mono tabular-nums">
            ~{formatNumberId(estimatedTokens.inputTokens)} teks
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            ~{formatNumberId(estimatedTokens.outputTokens)} audio
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {estimatedTokens.requestsCount} permintaan
          </span>
        </div>
      </div>

      {/* Remaining daily quota per model */}
      <div className="mt-4 space-y-3 border-t border-hairline pt-4">
        {modelRows.map((row) => (
          <div key={row.model}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-medium text-ink">{row.label}</span>
              <span
                className={`font-mono tabular-nums ${
                  row.isExhausted ? "font-medium text-warn" : "text-ink-muted"
                }`}
              >
                {row.isExhausted
                  ? row.resetText
                    ? `Habis · ~${row.resetText}`
                    : "Habis"
                  : `Sisa ${row.remaining}/${limit}`}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-canvas"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  row.isExhausted ? "bg-warn" : "bg-accent"
                }`}
                style={{ width: `${row.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Last audio actual usage + cumulative today */}
      <div className="mt-4 space-y-1.5 border-t border-hairline pt-4 text-xs">
        {lastUsage ? (
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-ink-muted">
              Audio terakhir ({formatModelShortName(lastUsage.modelUsed)})
            </span>
            <span className="font-mono font-medium tabular-nums text-ink">
              {lastUsage.cached
                ? "0 (cache)"
                : `${lastUsage.isEstimate ? "~" : ""}${formatNumberId(lastUsage.totalTokens)} token`}
            </span>
          </div>
        ) : null}

        <div className="flex items-baseline justify-between gap-2">
          <span className="text-ink-muted">Total token hari ini</span>
          <span className="font-mono font-medium tabular-nums text-ink">
            {formatNumberId(quotaRecord.totalTokens)} token
          </span>
        </div>
        {quotaRecord.totalTokens > 0 ? (
          <p className="font-mono text-[11px] tabular-nums text-ink-subtle">
            {formatNumberId(quotaRecord.totalInputTokens)} input ·{" "}
            {formatNumberId(quotaRecord.totalOutputTokens)} output
          </p>
        ) : null}
      </div>

      <p className="mt-3.5 border-t border-hairline pt-3 text-[11px] leading-relaxed text-ink-subtle">
        Sisa kuota dihitung dari pemakaian di aplikasi ini dan respons batas API (Google tidak
        menyediakan saldo kuota global lintas aplikasi).
      </p>
    </section>
  );
}
