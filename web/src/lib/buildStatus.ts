import type { MessageKey } from "@/i18n/messages";
/** Message key for a challenge build status; null for unknown values. */
export function buildStatusKey(status: string): MessageKey | null {
  switch (status) {
    case "ready":
      return "build_ready";
    case "building":
      return "build_building";
    case "failed":
    case "error":
      return "build_failed";
    case "pending":
      return "build_pending";
    default:
      return null;
  }
}
