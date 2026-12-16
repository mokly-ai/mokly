/** What a panel's key strip names: whether a row is active for its keys. */
export interface PanelKeys {
  rowActive: boolean;
}

/**
 * The keys that the strip names, each before what it does, and whether it
 * acts on the active row.
 */
const keyHints = [
  { keys: ["↑", "↓"], does: "Move", onRow: true },
  { keys: ["↵"], does: "Open", onRow: true },
  { keys: ["esc"], does: "Close", onRow: false },
] as const;

/**
 * The keys that end a panel, in the app's markup: Move and Open while a row
 * is active, and Close always, each key in a small cap before what it does.
 * Like the app's strip, it is hidden from assistive technology.
 */
export function KeyStrip({ rowActive }: PanelKeys) {
  const shown = keyHints.filter((hint) => rowActive || !hint.onRow);
  return (
    <div className="fo-panel-keys" aria-hidden="true">
      {shown.map((hint) => (
        <span key={hint.does} className="fo-panel-key-hint">
          {hint.keys.map((key) => (
            <kbd key={key} className="fo-panel-key">
              {key}
            </kbd>
          ))}
          {hint.does}
        </span>
      ))}
    </div>
  );
}
