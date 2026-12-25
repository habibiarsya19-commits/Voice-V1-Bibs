import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-5 bottom-5 z-50 inline-flex items-center gap-2.5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-xs font-medium text-ink shadow-md"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
      <span>Sedang luring — naskah dan riwayat tetap bisa disunting</span>
    </div>
  );
}
