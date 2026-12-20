/**
 * The row under the compare modes in every mode other than Current: the
 * Scroll together switch and, once a comparison loaded, Refresh. The switch
 * is a native checkbox with switch semantics laid over a drawn track, so its
 * label is its hit area and its name. It stays native in every form, because
 * it acts in place. A control with a key names it in `aria-keyshortcuts` and
 * in its key tooltip.
 */

import { useKeyTooltip, type KeyHints } from "../key-tooltip/key-tooltip.js";

import { RefreshGlyph } from "./compare-icons.js";

/** The row's controls that a host can give keys. */
export type CompareSyncControl = "refresh" | "scrollTogether";

/** Refresh's name. */
const REFRESH = "Refresh comparison";

/** Refresh, or its picture in a static depiction. */
function Refresh({
  interactive,
  keyHints,
  onRefresh,
}: {
  interactive: boolean;
  keyHints: KeyHints<CompareSyncControl> | undefined;
  onRefresh: (() => void) | undefined;
}) {
  const hint = useKeyTooltip({
    keys: keyHints?.keys.refresh,
    label: REFRESH,
    platform: keyHints?.platform,
  });
  if (!interactive)
    return (
      <span
        aria-label={REFRESH}
        className="mbk-compare-refresh mbk-reset"
        data-diff-refresh=""
        role="img"
        title={REFRESH}
      >
        <RefreshGlyph />
      </span>
    );
  return (
    <>
      <button
        {...hint.anchor}
        aria-keyshortcuts={hint.keyShortcuts}
        aria-label={REFRESH}
        className="mbk-compare-refresh mbk-reset"
        data-diff-refresh=""
        onClick={onRefresh}
        type="button"
      >
        <RefreshGlyph />
      </button>
      {hint.tooltip}
    </>
  );
}

export function CompareSync({
  interactive,
  keyHints,
  loaded,
  onRefresh,
  onTogether,
  together,
}: {
  interactive: boolean;
  keyHints: KeyHints<CompareSyncControl> | undefined;
  loaded: boolean;
  onRefresh: (() => void) | undefined;
  onTogether: ((on: boolean) => void) | undefined;
  together: boolean;
}) {
  const hint = useKeyTooltip({
    keys: keyHints?.keys.scrollTogether,
    label: "Scroll together",
    named: true,
    platform: keyHints?.platform,
  });
  return (
    <div className="mbk-compare-sync mbk-reset">
      <label {...hint.anchor} className="mbk-compare-switch mbk-reset">
        <span className="mbk-compare-switch-name mbk-reset">
          Scroll together
        </span>
        <input
          aria-keyshortcuts={hint.keyShortcuts}
          checked={together}
          className="mbk-reset"
          data-diff-scroll-together=""
          onChange={(event) => onTogether?.(event.currentTarget.checked)}
          role="switch"
          type="checkbox"
        />
        <span
          aria-hidden="true"
          className="mbk-compare-switch-track mbk-reset"
        />
      </label>
      {hint.tooltip}
      {loaded ? (
        <Refresh
          interactive={interactive}
          keyHints={keyHints}
          onRefresh={onRefresh}
        />
      ) : null}
    </div>
  );
}
