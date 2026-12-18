import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/viewer-key-sheet.css";
import { LayerBeneath } from "../../../components/layer-beneath";
import { Panel } from "../../../entries/design/panel.mockup";
import { Switch } from "../../../entries/design/switch.mockup";
import {
  viewerKeyColumns,
  type ViewerKeyChord,
  type ViewerKeyGroup,
  type ViewerKeyRow,
} from "../../../fixtures/viewer-keys";
import { Action } from "../page-parts";

import { ViewerChrome } from "./chrome";

/** The page of the key sheet over the viewer. */
export const viewerKeySheetPath = "product/viewer/standalone/keys";

/**
 * The strokes of the Apple modifiers on a 16-unit grid, drawn because not
 * every font draws the characters, as the package's search hint draws `⌘`.
 */
const modifierStrokes = {
  mod: {
    name: "Command",
    d: "M6 6h4v4H6zM6 6V4.5A1.5 1.5 0 1 0 4.5 6H6M10 6V4.5a1.5 1.5 0 1 1 1.5 1.5H10M10 10v1.5a1.5 1.5 0 1 0 1.5-1.5H10M6 10v1.5a1.5 1.5 0 1 1-1.5-1.5H6",
  },
  ctrl: { name: "Control", d: "m4.2 9.6 3.8-3.8 3.8 3.8" },
  shift: { name: "Shift", d: "M8 2.6 2.9 8.1h2.8v5.1h4.6V8.1h2.8z" },
} as const;

function isModifier(key: string): key is keyof typeof modifierStrokes {
  return key in modifierStrokes;
}

/** One key's cap: a drawn modifier, named for assistive technology, or the key. */
function Cap({ name }: { name: string }) {
  if (!isModifier(name)) return <kbd className="fo-panel-key">{name}</kbd>;
  const stroke = modifierStrokes[name];
  return (
    <kbd className="fo-panel-key">
      <svg
        aria-label={stroke.name}
        fill="none"
        height={11}
        role="img"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        viewBox="0 0 16 16"
        width={11}
      >
        <path d={stroke.d} />
      </svg>
    </kbd>
  );
}

function Chord({ chord }: { chord: ViewerKeyChord }) {
  return (
    <kbd className="fo-key-chord">
      {chord.map((key) => (
        <Cap key={key} name={key} />
      ))}
    </kbd>
  );
}

/** One command: its label, and its chords joined by "or". */
function Row({ row }: { row: ViewerKeyRow }) {
  return (
    <div className="fo-key-row">
      <dt>{row.label}</dt>
      <dd>
        {row.chords.map((chord, index) => (
          <span className="fo-key-chords" key={chord.join("+")}>
            {index > 0 ? <span className="fo-key-or">or</span> : null}
            <Chord chord={chord} />
          </span>
        ))}
      </dd>
    </div>
  );
}

function Group({ group }: { group: ViewerKeyGroup }) {
  const id = "key-group-" + group.id;
  return (
    <section aria-labelledby={id} className="fo-key-group">
      <h2 className="fo-key-heading" id={id}>
        {group.title}
      </h2>
      <dl className="fo-key-list">
        {group.rows.map((row) => (
          <Row key={row.id} row={row} />
        ))}
      </dl>
    </section>
  );
}

/**
 * The key sheet over the viewer, as `?` opens it in the cloud: the viewer's
 * panel frame over the inert viewer, a wider frame than the other panels,
 * with the Single-key shortcuts switch on, as by default, and every key by
 * group in two columns, one on a phone. The keys of the shell come first,
 * and the cloud's own keys, Agent, Switch branch and History, end the
 * sheet in their own group. Close returns to the viewer.
 */
export function ViewerKeySheetScreen({ viewport }: { viewport: Viewport }) {
  return (
    <div
      className="folio-root fo-viewer-screen"
      data-mkc-screen={viewerKeySheetPath}
    >
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome viewport={viewport} published layered />
      </LayerBeneath>
      <div
        id="main"
        role="main"
        className="fo-viewer-surface fo-canvas-panel fo-key-sheet"
      >
        <Panel
          moklyInstance="panel-keys"
          label="Keyboard shortcuts"
          header={<h1 className="fo-viewer-panel-title">Keyboard shortcuts</h1>}
          actions={
            <Action
              instance="keys-close"
              label="Close"
              tone="quiet"
              size="sm"
              to="product/viewer/standalone"
            />
          }
        >
          <div className="fo-key-switch">
            <Switch
              moklyInstance="single-key-shortcuts"
              label="Single-key shortcuts"
              value
            />
          </div>
          <div className="fo-key-columns">
            {viewerKeyColumns.map((column) => (
              <div className="fo-key-column" key={column[0]?.id}>
                {column.map((group) => (
                  <Group group={group} key={group.id} />
                ))}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
