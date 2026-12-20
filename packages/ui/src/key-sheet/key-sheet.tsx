/**
 * The key sheet: a modal dialog named Keyboard shortcuts that lists the keys
 * of the shell by group. Its head holds the title and Close, and the
 * Single-key shortcuts switch follows on its own row. The groups stand in
 * two columns, and below the layout breakpoint the sheet is a bottom sheet
 * with one column. While the switch is off, each single-character key dims.
 *
 * With `onClose` the sheet opens as a modal dialog when it mounts: focus
 * stays in it, no keydown in it reaches the page's other listeners, Escape
 * and Close call `onClose`, and when it unmounts focus returns to the element
 * that had it before. Without `onClose` it is the static depiction of a page
 * that runs no script: Close links to `closeHref`, or is a picture, and the
 * native switch still dims the keys in place.
 */

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import type { KeyPlatform } from "../key-cap/key-cap.js";

import { Group, keyColumns, type KeySheetGroup } from "./key-sheet-groups.js";

export type { KeySheetGroup, KeySheetRow } from "./key-sheet-groups.js";

/** The sheet's title, which also names the dialog. */
const TITLE = "Keyboard shortcuts";

/** Close: a button, a link of a static depiction, or a picture. */
function Close({
  href,
  onClose,
}: {
  href: string | undefined;
  onClose: (() => void) | undefined;
}) {
  const glyph = <CanvasIcon name="close" />;
  const className = "mbk-keys-close mbk-reset";
  if (onClose !== undefined)
    return (
      <button
        aria-label="Close"
        className={className}
        onClick={onClose}
        type="button"
      >
        {glyph}
      </button>
    );
  if (href !== undefined)
    return (
      <a aria-label="Close" className={className} href={href}>
        {glyph}
      </a>
    );
  return (
    <span aria-label="Close" className={className} role="img">
      {glyph}
    </span>
  );
}

/**
 * The modal dialog around the sheet's content. Escape closes the dialog
 * natively, and its `cancel` event, the reader's close request, reaches
 * `onClose`. Its `close` event does not, because the effect's own `close()`
 * fires it too, such as when React's StrictMode or a host's `<Activity>`
 * runs the cleanup while the sheet stays.
 */
function ModalSheet({
  children,
  labelId,
  onClose,
}: {
  children: ReactNode;
  labelId: string;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const before = element.ownerDocument.activeElement;
    if (!element.open) element.showModal();
    return () => {
      if (element.open) element.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    <dialog
      aria-labelledby={labelId}
      className="mbk-keys mbk-reset"
      data-keys-modal=""
      onCancel={() => close.current()}
      // Only the sheet's own keys act while it is open.
      onKeyDown={(event) => event.stopPropagation()}
      ref={dialog}
    >
      {children}
    </dialog>
  );
}

export function KeySheet({
  closeHref,
  extraGroups = [],
  groups,
  onClose,
  onSingleKeysChange,
  platform,
  singleKeys,
}: {
  /** The address that a static depiction's Close opens. */
  closeHref?: string | undefined;
  /** The groups after the shell's, such as a host's keys, in their order. */
  extraGroups?: readonly KeySheetGroup[] | undefined;
  /** The shell's groups, in their order. */
  groups: readonly KeySheetGroup[];
  /** Receives Escape and each press of Close; with it, the sheet is modal. */
  onClose?: (() => void) | undefined;
  /** Receives each change of the switch, with its new state. */
  onSingleKeysChange?: ((on: boolean) => void) | undefined;
  platform: KeyPlatform;
  /** Whether single-key shortcuts are on, which checks the switch. */
  singleKeys: boolean;
}) {
  const id = useId();
  const labelId = `${id}-title`;
  const content = (
    <>
      <header className="mbk-keys-head mbk-reset">
        <h2 className="mbk-keys-title mbk-reset" id={labelId}>
          {TITLE}
        </h2>
        <Close href={closeHref} onClose={onClose} />
      </header>
      <label className="mbk-keys-switch mbk-reset">
        <span className="mbk-keys-switch-name mbk-reset">
          Single-key shortcuts
        </span>
        <input
          className="mbk-reset"
          role="switch"
          type="checkbox"
          {...(onSingleKeysChange === undefined
            ? { defaultChecked: singleKeys }
            : {
                checked: singleKeys,
                onChange: (event) =>
                  onSingleKeysChange(event.currentTarget.checked),
              })}
        />
        <span aria-hidden="true" className="mbk-keys-track mbk-reset" />
      </label>
      <div className="mbk-keys-body mbk-reset">
        {keyColumns(groups, extraGroups).map((column, index) => (
          <div className="mbk-keys-column mbk-reset" key={index}>
            {column.map((group) => (
              <Group
                group={group}
                idPrefix={id}
                key={group.id}
                platform={platform}
              />
            ))}
          </div>
        ))}
      </div>
    </>
  );
  if (onClose !== undefined)
    return (
      <ModalSheet labelId={labelId} onClose={onClose}>
        {content}
      </ModalSheet>
    );
  return (
    <section
      aria-labelledby={labelId}
      aria-modal="true"
      className="mbk-keys mbk-reset"
      role="dialog"
    >
      {content}
    </section>
  );
}
