import { toast } from "sonner";
import type { MessageKey } from "@/i18n/messages";

/**
 * Toast for a page that failed to load. "not found" and "forbidden" are
 * skipped: those pages already render their own not-found card.
 */
export function toastLoadError(cause: unknown, t: (key: MessageKey) => string) {
  const msg = cause instanceof Error ? cause.message.trim().toLowerCase() : "";
  if (msg === "not found" || msg === "forbidden") return;
  toast.error(t("load_failed"));
}
