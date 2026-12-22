import { DESKTOP_LANDING } from "./handoff.js";
import { isDesktopAddress } from "./origin.js";

/** The tabs that a window restores at the next launch. */
export interface SavedTabs {
  addresses: string[];
  active: number;
}

const tabLimit = 50;

/** A desktop page other than the sign-in landing, whose query holds a code. */
function restorable(address: unknown): address is string {
  if (typeof address !== "string") return false;
  const url = URL.parse(address);
  return (
    url !== null && isDesktopAddress(url) && url.pathname !== DESKTOP_LANDING
  );
}

/** Read saved tabs; damaged state and foreign addresses restore nothing. */
export function readSavedTabs(text: string): SavedTabs {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null) throw new Error();
    const { addresses, active } = value as Record<string, unknown>;
    if (!Array.isArray(addresses)) throw new Error();
    const kept = addresses.filter(restorable).slice(0, tabLimit);
    const index =
      Number.isSafeInteger(active) &&
      typeof active === "number" &&
      addresses[active] !== undefined
        ? kept.indexOf(addresses[active] as string)
        : -1;
    return { addresses: kept, active: Math.max(index, 0) };
  } catch {
    return { addresses: [], active: 0 };
  }
}

/** Keep only the addresses that a later launch restores. */
export function writeSavedTabs(saved: SavedTabs): string {
  const active = saved.addresses[saved.active];
  const addresses = saved.addresses.filter(restorable).slice(0, tabLimit);
  return JSON.stringify({
    addresses,
    active: Math.max(addresses.indexOf(active), 0),
  });
}
