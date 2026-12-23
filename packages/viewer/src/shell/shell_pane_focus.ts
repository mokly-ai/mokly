import type { ShellElements } from "./root_context.js";

interface Pane {
  region: HTMLElement;
  target: HTMLElement;
}

/** A region can participate only while its focus target shows. */
function visiblePane(
  region: HTMLElement | null,
  target = region,
): Pane | undefined {
  return region && target && target.getClientRects().length
    ? { region, target }
    : undefined;
}

/** Move focus between the catalogue, the canvas and the right panel. */
export function focusShellPane(
  elements: ShellElements | undefined,
  direction: 1 | -1,
): boolean {
  if (!elements) return false;
  const catalogue = elements.navigation.current;
  const panes = [
    visiblePane(
      elements.cataloguePanel.current ?? catalogue,
      elements.collapseAll.current,
    ),
    visiblePane(elements.main.current),
    visiblePane(elements.panel.current, elements.panelTab.current),
  ].filter((pane) => pane !== undefined);
  const active = elements.root.current?.ownerDocument.activeElement;
  // The main region also contains the right panel. Take the inner region.
  const current = panes.findLastIndex(({ region }) =>
    region.contains(active ?? null),
  );
  const next =
    current === -1
      ? direction === 1
        ? panes[0]
        : panes.at(-1)
      : panes[(current + direction + panes.length) % panes.length];
  if (!next) return false;
  next.target.focus({ preventScroll: true });
  return next.target.ownerDocument.activeElement === next.target;
}
