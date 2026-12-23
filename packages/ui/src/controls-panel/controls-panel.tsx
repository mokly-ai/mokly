/**
 * The Props tab's controls: the form that edits the shown entry's props, and
 * the saved props of an entry that cannot be edited here. The host owns the
 * edit state and the wording. It names the elements that its recovery
 * actions focus through `focus`. A static depiction that runs no script gives
 * an action an address, which draws it as a link.
 */

import type { ReactNode, RefCallback } from "react";

import { TextButton } from "../text-button/text-button.js";

/** The elements of the panel that a host's recovery action can focus. */
export type ControlsFocus = "heading" | "fields" | "notice";

/** Names an element of the panel for the host's focus requests. */
export type ControlsFocusRef = (
  target: ControlsFocus,
) => RefCallback<HTMLElement>;

/**
 * An alert above the fields: a message about invalid values, or a failed or
 * expired render with its title, its body, and the action that renders again.
 */
export type ControlsAlert =
  { text: string } | { action: string; body: string; title: string };

/** The start of editing: preparing, or failed with an action that tries again. */
export type ControlsStart =
  | { status: "preparing"; text: string }
  | { action: string; status: "failed"; text: string };

/** The wording of the edit form, which the host supplies. */
export interface ControlsPanelWording {
  /** The count of the edited props, such as "2 props edited". */
  edited: string;
  /** The form's heading, which only assistive tools read, such as "Edit props". */
  heading: string;
  /** The reset button, such as "Reset to Default". */
  reset: string;
}

/** One alert: what failed, and one action when one exists. */
function AlertView({
  alert,
  onRetry,
  retryHref,
}: {
  alert: ControlsAlert;
  onRetry: (() => void) | undefined;
  retryHref: string | undefined;
}) {
  if ("text" in alert)
    return (
      <p className="mbk-control-alert mbk-reset" role="alert">
        {alert.text}
      </p>
    );
  return (
    <div className="mbk-control-alert mbk-reset" role="alert">
      <strong className="mbk-reset">{alert.title}</strong>
      <p className="mbk-reset">{alert.body}</p>
      <TextButton href={retryHref} onClick={onRetry}>
        {alert.action}
      </TextButton>
    </div>
  );
}

/**
 * The foot of the edit form: while props differ from the saved props, their
 * count and Reset, and after a reset, the status that says so.
 */
function ControlsFoot({
  dirty,
  onReset,
  resetHref,
  restored,
  wording,
}: {
  dirty: boolean;
  onReset: (() => void) | undefined;
  resetHref: string | undefined;
  restored: string | undefined;
  wording: ControlsPanelWording;
}) {
  return (
    <div className="mbk-controls-foot mbk-reset">
      <p className="mbk-controls-restored mbk-reset" role="status">
        {restored}
      </p>
      {dirty ? (
        <>
          <span className="mbk-controls-edited mbk-reset">
            {wording.edited}
          </span>
          {resetHref === undefined ? (
            <button
              className="mbk-controls-reset mbk-reset"
              onClick={() => onReset?.()}
              type="button"
            >
              {wording.reset}
            </button>
          ) : (
            <a className="mbk-controls-reset mbk-reset" href={resetHref}>
              {wording.reset}
            </a>
          )}
        </>
      ) : null}
    </div>
  );
}

/**
 * The form that edits the props of the shown entry or of a component on it:
 * an alert, the start of editing, the fields, which stay disabled until
 * editing starts, and the foot with the count of the edited props and Reset.
 * `extra` follows the fields, such as props without a control.
 */
export function ControlsPanel({
  alert,
  children,
  dirty,
  extra,
  focus,
  onReset,
  onRetry,
  onStart,
  resetHref,
  restored,
  retryHref,
  start,
  startHref,
  wording,
}: {
  alert?: ControlsAlert | undefined;
  /** The fields. */
  children?: ReactNode;
  /** Whether the props differ from the saved props. */
  dirty: boolean;
  extra?: ReactNode;
  focus?: ControlsFocusRef | undefined;
  /** Receives each press of Reset. */
  onReset?: (() => void) | undefined;
  /** Receives each press of the alert's action. */
  onRetry?: (() => void) | undefined;
  /** Receives each press of the action of a failed start. */
  onStart?: (() => void) | undefined;
  /**
   * The address that Reset opens in a static depiction, such as a document
   * that shows the saved props restored. Reset is then a link.
   */
  resetHref?: string | undefined;
  /** The status after a reset, such as "Saved props restored." */
  restored?: string | undefined;
  /** The address that the alert's action opens in a static depiction. */
  retryHref?: string | undefined;
  start?: ControlsStart | undefined;
  /** The address that the action of a failed start opens in a static depiction. */
  startHref?: string | undefined;
  wording: ControlsPanelWording;
}) {
  return (
    <section className="mbk-component-controls mbk-reset">
      <h3
        className="mbk-controls-title mbk-reset"
        ref={focus?.("heading")}
        tabIndex={-1}
      >
        {wording.heading}
      </h3>
      {alert ? (
        <AlertView alert={alert} onRetry={onRetry} retryHref={retryHref} />
      ) : null}
      {start?.status === "preparing" ? (
        <p
          className="mbk-controls-notice mbk-reset"
          ref={focus?.("notice")}
          role="status"
          tabIndex={-1}
        >
          {start.text}
        </p>
      ) : null}
      {start?.status === "failed" ? (
        <p className="mbk-control-alert mbk-reset" role="alert">
          {start.text}{" "}
          <TextButton href={startHref} onClick={onStart}>
            {start.action}
          </TextButton>
        </p>
      ) : null}
      <fieldset
        className="mbk-control-fieldset mbk-reset"
        disabled={start !== undefined}
        ref={focus?.("fields")}
      >
        {children}
      </fieldset>
      {extra}
      <ControlsFoot
        dirty={dirty}
        onReset={onReset}
        resetHref={resetHref}
        restored={restored}
        wording={wording}
      />
    </section>
  );
}

/**
 * The saved props of an entry that cannot be edited here, with the reason.
 * The props and the slots follow.
 */
export function SavedPropsPanel({
  children,
  focus,
  heading,
  notice,
  title,
}: {
  /** The props and the slots. */
  children?: ReactNode;
  focus?: ControlsFocusRef | undefined;
  /** The panel's heading, such as "Saved props". */
  heading: string;
  /** Why the props cannot be edited here. */
  notice: string;
  /** The shown entry's title. */
  title: string;
}) {
  return (
    <section className="mbk-component-controls mbk-reset">
      <div className="mbk-controls-heading mbk-reset">
        <h3 className="mbk-reset" ref={focus?.("heading")} tabIndex={-1}>
          {heading}
        </h3>
        <p className="mbk-reset">{title}</p>
      </div>
      <p className="mbk-controls-notice mbk-reset">{notice}</p>
      {children}
    </section>
  );
}
