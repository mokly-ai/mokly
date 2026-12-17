import type { DesktopLocalBridge } from "../../../desktop/src/local-bridge";

export type LocalBridge =
  | { status: "available"; bridge: DesktopLocalBridge }
  | { status: "unavailable" };

export function readLocalBridge(): LocalBridge {
  const bridge =
    typeof window === "undefined" ? undefined : window.moklyDesktop;
  return bridge === undefined
    ? { status: "unavailable" }
    : { status: "available", bridge };
}
