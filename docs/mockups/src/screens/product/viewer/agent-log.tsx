import type { ReactNode } from "react";

import { CanvasIcon } from "@mokly/ui/icons";

import { ErrorDetails } from "../../../components/error-details";
import type { AgentStep, ChangedFile } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import type { AgentGlyphName } from "../agent-icons";

/**
 * The parts of a session's log, in the order a turn adds them: the member's
 * message with the elements it picked, the steps that the agent reports, a
 * diff for each file that it changed, its reply, and a result that Publish
 * adds. The log reads top to bottom, as the runner's events arrive.
 */

/** A line of the session's own, such as where it started, in muted mono. */
export function AgentNote({ children }: { children: ReactNode }) {
  return <p className="fo-agent-note">{children}</p>;
}

/**
 * An element picked on the stage, as a chip: the component glyph and the
 * component's name. In the composer it carries the control that removes it.
 */
export function PickedChip({
  component,
  remove,
}: {
  component: string;
  remove?: ReactNode;
}) {
  return (
    <span className="fo-agent-chip">
      <span className="fo-agent-chip-name">
        <CanvasIcon name="component" size={11} />
        {component}
      </span>
      {remove}
    </span>
  );
}

/** The member's message, with the element it references before its text. */
export function AgentPrompt({
  who,
  picked,
  children,
}: {
  /** Who sent it, which a screen reader hears first. */
  who: string;
  picked?: string;
  children: ReactNode;
}) {
  return (
    <div className="fo-agent-prompt">
      <span className="fo-sr-only">{who}: </span>
      {picked && <PickedChip component={picked} />}
      {children}
    </div>
  );
}

/** The glyph of a step: done, or running while the turn works on it. */
function stepGlyph(running: boolean): AgentGlyphName {
  return running ? "running" : "done";
}

/**
 * The steps the agent reported, each its verb and its file in mono. The last
 * one runs while the turn works.
 */
export function AgentSteps({
  steps,
  running,
}: {
  steps: readonly AgentStep[];
  running?: AgentStep;
}) {
  const rows = running === undefined ? steps : [...steps, running];
  return (
    <ul className="fo-agent-steps" aria-label="Steps">
      {rows.map((step, index) => {
        const live = running !== undefined && index === rows.length - 1;
        return (
          <li
            key={step.verb + step.target}
            className="fo-agent-step"
            data-running={live ? "" : undefined}
          >
            <AgentGlyph name={stepGlyph(live)} size={14} />
            <span>
              {step.verb} <code>{step.target}</code>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The added and the removed lines of a diff, as its head counts them. */
function counts(file: ChangedFile): { added: number; removed: number } {
  return {
    added: file.lines.filter(([kind]) => kind === "add").length,
    removed: file.lines.filter(([kind]) => kind === "del").length,
  };
}

/**
 * One changed file: its path and its counts above the lines of its diff, an
 * added line on the signal tint and a removed one on the danger tint. A line
 * longer than the panel ends in an ellipsis.
 */
export function FileDiff({ file }: { file: ChangedFile }) {
  const { added, removed } = counts(file);
  return (
    <section className="fo-agent-diff" aria-label={file.path}>
      <div className="fo-agent-diff-head">
        <code className="fo-agent-diff-path">{file.path}</code>
        <span className="fo-agent-diff-counts">
          <span className="fo-agent-diff-added">+{added}</span>
          <span className="fo-agent-diff-removed">−{removed}</span>
          <span className="fo-sr-only">
            , {added} added, {removed} removed
          </span>
        </span>
      </div>
      <pre className="fo-agent-diff-lines">
        {file.lines.map(([kind, text], index) => (
          <code
            key={index}
            className={"fo-agent-diff-line fo-agent-diff-" + kind}
          >
            {text}
          </code>
        ))}
      </pre>
    </section>
  );
}

/** The agent's reply beside its mark, while it streams or once it is done. */
export function AgentReply({
  agent,
  children,
}: {
  agent: string;
  children: ReactNode;
}) {
  return (
    <div className="fo-agent-reply">
      <span className="fo-agent-mark">
        <AgentGlyph name="agent" size={14} />
      </span>
      <div className="fo-agent-reply-body">
        <span className="fo-sr-only">{agent}: </span>
        {children}
      </div>
    </div>
  );
}

/** One paragraph of a reply; a reply that still streams ends in a caret. */
export function ReplyText({
  streaming = false,
  children,
}: {
  streaming?: boolean;
  children: ReactNode;
}) {
  return (
    <p className="fo-agent-reply-text">
      {children}
      {streaming && <span className="fo-agent-caret" aria-hidden="true" />}
    </p>
  );
}

/** What Publish did, with its glyph and the link to it on GitHub. */
export function AgentEvent({
  glyph,
  children,
  link,
}: {
  glyph: AgentGlyphName;
  children: ReactNode;
  link?: ReactNode;
}) {
  return (
    <div className="fo-agent-event" role="status">
      <AgentGlyph name={glyph} size={14} />
      <span className="fo-agent-event-text">{children}</span>
      {link}
    </div>
  );
}

/**
 * A turn that failed: what failed, the one way to try it again, and the
 * reference Mokly answered with in a closed disclosure.
 */
export function AgentFailure({
  title,
  action,
  reference,
}: {
  title: string;
  action: ReactNode;
  reference?: string;
}) {
  return (
    <div className="fo-agent-failure" role="alert">
      <p className="fo-agent-failure-title">{title}</p>
      <div>{action}</div>
      <ErrorDetails reference={reference} />
    </div>
  );
}
