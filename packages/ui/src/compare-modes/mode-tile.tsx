/**
 * One compare mode's tile: the mode's icon, its name, and its key in a badge
 * that assistive technology skips, so the tile's name is the mode's name. A
 * tile takes one of three forms: with an address it is a link, which names
 * the shown mode as the current page; otherwise it is a toggle button that
 * reports its mode and names its key as its shortcut while the key acts, or
 * inert text in a static depiction. While single-key shortcuts are off, the
 * key does not act: the badge dims, and the button names no shortcut.
 */

import {
  actingKeys,
  ariaKeyShortcuts,
  type KeyPlatform,
} from "../key-cap/key-cap.js";

import { CompareModeIcon } from "./compare-icons.js";
import type { CompareMode } from "./compare-modes.js";

export function ModeTile({
  href,
  interactive,
  mode,
  name,
  onMode,
  platform,
  shortcut,
  shown,
  singleKeys,
}: {
  href: string | undefined;
  interactive: boolean;
  mode: CompareMode;
  name: string;
  onMode: ((mode: CompareMode) => void) | undefined;
  platform: KeyPlatform;
  /** The mode's key, such as `2`. */
  shortcut: string;
  /** Whether the tile's mode is the shown mode. */
  shown: boolean;
  /** Whether single-key shortcuts are on; off, the key does not act. */
  singleKeys: boolean;
}) {
  const keys = [shortcut];
  const keyOff = actingKeys(keys, singleKeys).length === 0;
  const body = (
    <>
      <CompareModeIcon mode={mode} />
      <span className="mbk-compare-name mbk-reset">{name}</span>
      <kbd
        aria-hidden="true"
        className="mbk-compare-key mbk-reset"
        data-key-off={keyOff ? "" : undefined}
      >
        {shortcut}
      </kbd>
    </>
  );
  if (href !== undefined)
    return (
      <a
        aria-current={shown ? "page" : undefined}
        className="mbk-compare-tile mbk-reset"
        data-diff-mode={mode}
        href={href}
      >
        {body}
      </a>
    );
  if (!interactive)
    return (
      <span
        aria-current={shown ? "page" : undefined}
        className="mbk-compare-tile mbk-reset"
        data-diff-mode={mode}
      >
        {body}
      </span>
    );
  return (
    <button
      aria-keyshortcuts={ariaKeyShortcuts(keys, platform, singleKeys)}
      aria-pressed={shown}
      className="mbk-compare-tile mbk-reset"
      data-diff-mode={mode}
      onClick={() => onMode?.(mode)}
      type="button"
    >
      {body}
    </button>
  );
}
