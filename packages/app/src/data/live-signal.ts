import type { LiveSignal } from "../api/types";

function isLiveSignal(message: unknown): message is LiveSignal {
  if (message === null || typeof message !== "object" || !("type" in message)) {
    return false;
  }
  return (
    message.type === "resync" ||
    (message.type === "notice" &&
      "kind" in message &&
      typeof message.kind === "string" &&
      "id" in message &&
      typeof message.id === "string" &&
      "sequence" in message &&
      typeof message.sequence === "number" &&
      Number.isInteger(message.sequence))
  );
}

export function readSignal(data: unknown): LiveSignal | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const message: unknown = JSON.parse(data);
    return isLiveSignal(message) ? message : undefined;
  } catch {
    return undefined;
  }
}
