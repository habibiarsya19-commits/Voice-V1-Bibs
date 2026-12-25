import { Loader2, Volume2 } from "lucide-react";
import type { ViewId } from "../types";

interface TopBarProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  canGenerate: boolean;
  historyCount: number;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string }> = [
  { id: "studio", label: "Studio" },
  { id: "history", label: "Riwayat" },
  { id: "guide", label: "Panduan" },
];

export function TopBar({
  activeView,
  onSelectView,
  onGenerate,
  isGenerating,
  canGenerate,
  historyCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:gap-8 sm:px-8">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => onSelectView("studio")}
          className="whitespace-nowrap shrink-0 font-display text-xl font-semibold tracking-tight text-ink transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Ruang Baca
        </button>

        {/* Zone 2: Primary navigation */}
        <nav aria-label="Navigasi utama" className="flex items-center gap-5 sm:gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const showCount = item.id === "history" && historyCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 ${
                  isActive ? "text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                {item.label}
                {showCount ? (
                  <span className="ml-1 font-mono text-xs tabular-nums text-ink-subtle">
                    ({historyCount})
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className={`absolute right-0 bottom-0 left-0 h-[1.5px] origin-center bg-accent transition-transform duration-200 ${
                    isActive ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !canGenerate}
            className="btn-tactile btn-sheen inline-flex min-h-10 items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isGenerating ? "Memproses..." : "Buat Audio"}</span>
            <span className="sm:hidden">{isGenerating ? "Proses" : "Buat"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
