/**
 * One compare mode of the row: the mode's icon, named by the mode. A mode
 * takes one of three forms: with an address it is a link, which names the
 * shown mode as the current page; otherwise it is a toggle button that
 * reports its mode, or a picture of itself in a static depiction. The button
 * names its key in `aria-keyshortcuts`, and its key tooltip shows its name
 * with that key.
 */

import { useKeyTooltip, type KeyHints } from "../key-tooltip/key-tooltip.js";

import { CompareModeIcon } from "./compare-icons.js";
import type { CompareMode } from "./compare-modes.js";

export function ModeButton({
  href,
  interactive,
  keyHints,
  mode,
  name,
  onMode,
  shown,
}: {
  href: string | undefined;
  interactive: boolean;
  /** The key of each mode, which its tooltip names. */
  keyHints: KeyHints<CompareMode> | undefined;
  mode: CompareMode;
  name: string;
  onMode: ((mode: CompareMode) => void) | undefined;
  /** Whether the mode is the shown one. */
  shown: boolean;
}) {
  const hint = useKeyTooltip({ control: mode, keyHints, label: name });
  const icon = <CompareModeIcon mode={mode} />;
  const className = "mbk-compare-mode mbk-reset";
  if (href !== undefined)
    return (
      <a
        aria-current={shown ? "page" : undefined}
        aria-label={name}
        className={className}
        data-diff-mode={mode}
        href={href}
        title={name}
      >
        {icon}
      </a>
    );
  if (!interactive)
    return (
      <span
        aria-current={shown ? "page" : undefined}
        aria-label={name}
        className={className}
        data-diff-mode={mode}
        role="img"
        title={name}
      >
        {icon}
      </span>
    );
  return (
    <>
      <button
        {...hint.anchor}
        aria-keyshortcuts={hint.keyShortcuts}
        aria-label={name}
        aria-pressed={shown}
        className={className}
        data-diff-mode={mode}
        onClick={() => onMode?.(mode)}
        type="button"
      >
        {icon}
      </button>
      {hint.tooltip}
    </>
  );
}
