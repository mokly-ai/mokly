import type { RowMenuContent } from "../../../components/responsive-menu";
import { ResponsiveMenu } from "../../../entries/layout/responsive-menu.mockup";
import type { ApiKey } from "../../../fixtures/api-keys";
import type { ScreenState } from "../../../fixtures/product-states";
import { failureReference } from "../../../fixtures/product-states";
import type { Area } from "../../../fixtures/scopes";
import { accessLines } from "../../../fixtures/scopes";
import { Action, Pending, Section, StateMessage } from "../page-parts";
import { NoteRowPlaceholder } from "../placeholder-rows";
import { ControlPlaceholder } from "../placeholders";

import { MenuTriggerPlaceholder } from "./row-placeholders";

/**
 * A row's own actions, which its trigger and its open sheet share: revoking
 * what the row names, named by what it does.
 */
export function revokeMenu(name: string): RowMenuContent {
  return {
    accessibilityLabel: "Actions for " + name,
    title: name,
    entries: [{ id: "revoke", label: "Revoke", danger: true }],
  };
}

/**
 * One API key: its name, the start of its secret, what it may do, the one
 * project a personal key is limited to, and how long it lasts and when it was
 * last used, with its own actions behind one three-dot trigger for a reader
 * who manages the pane's keys.
 */
function KeyRow({
  apiKey,
  areas,
  instance,
  menuOpen,
  manage,
}: {
  apiKey: ApiKey;
  areas: readonly Area[];
  instance: string;
  menuOpen: boolean;
  manage: boolean;
}) {
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">{apiKey.name}</span>
          </div>
          <code className="mono-value">{apiKey.prefix}</code>
          <span className="fo-note-detail">
            {accessLines(apiKey.scopes, areas).join(" · ")}
          </span>
          {apiKey.project !== undefined && (
            <span className="fo-note-detail">{apiKey.project + " only"}</span>
          )}
          <span className="fo-note-detail numeric">
            {apiKey.ends + " · " + apiKey.used}
          </span>
        </div>
        {manage && (
          <ResponsiveMenu
            moklyInstance={instance}
            {...revokeMenu(apiKey.name)}
            open={menuOpen}
            hostedSheet
          />
        )}
      </div>
    </div>
  );
}

/** The width of Create key at the section action's size, in px. */
const createKeyWidth = 109;

/** What one key pane lists, and where its controls lead. */
export type KeyPaneContent = {
  keys: readonly ApiKey[];
  /** The areas the pane's keys reach, in the words its rows use. */
  areas: readonly Area[];
  /** The pane's own drawing, which its retry reloads. */
  pane: string;
  /** The create modal's drawing. */
  create: string;
  /** What the pane's read is called while it runs. */
  loading: string;
  /** What the pane says to its reader while it has no key. */
  empty: { title: string; line: string };
};

/**
 * The active keys under their heading, with the one control that makes
 * another for a reader who manages the pane's keys. While the list is read it
 * keeps this layout: only a list with a key shows the heading and the
 * section's control, so both wait in their own places, and one placeholder row
 * stands for the keys, with a bar for each of its lines and a placeholder for
 * the row's menu.
 */
function ActiveKeys({
  content,
  openRow,
  manage = true,
  waiting = false,
}: {
  content: KeyPaneContent;
  openRow?: number;
  manage?: boolean;
  waiting?: boolean;
}) {
  return (
    <div className="fo-stack">
      <Section
        title={waiting ? { bar: "6em" } : "Active keys"}
        action={
          !manage ? undefined : waiting ? (
            <ControlPlaceholder size="sm" width={createKeyWidth} />
          ) : (
            <Action
              label="Create key"
              to={content.create}
              size="sm"
              icon="start"
            />
          )
        }
      >
        {waiting ? (
          <NoteRowPlaceholder
            lines={["mono-value", "fo-note-detail", "fo-note-detail numeric"]}
            end={<MenuTriggerPlaceholder />}
          />
        ) : (
          content.keys.map((apiKey, index) => (
            <KeyRow
              key={apiKey.name}
              apiKey={apiKey}
              areas={content.areas}
              instance={"key-actions-" + index}
              menuOpen={index === openRow}
              manage={manage}
            />
          ))
        )}
      </Section>
    </div>
  );
}

/**
 * A key pane's body in each of its four states. Creating a key, revealing its
 * secret and revoking one are questions the pane asks in a modal over itself,
 * so this list keeps its place while the reader answers. `openRow` is the row
 * whose menu is open. A reader who does not manage the pane's keys, such as a
 * member reading a project's keys, reads the list, and the pane with no key,
 * with no control.
 */
export function KeyPaneBody({
  state,
  content,
  openRow,
  manage = true,
}: {
  state: ScreenState;
  content: KeyPaneContent;
  openRow?: number;
  manage?: boolean;
}) {
  if (state === "loading")
    return (
      <Pending label={content.loading} labelMode="screen-reader-only">
        <ActiveKeys content={content} waiting />
      </Pending>
    );
  if (state === "error")
    return (
      <StateMessage
        title="API keys couldn’t load"
        error
        reference={failureReference}
        action={
          <Action
            label="Try again"
            to={content.pane}
            tone="primary"
            size="md"
            icon="retry"
          />
        }
      />
    );
  if (state === "empty")
    return (
      <StateMessage
        title={content.empty.title}
        icon="tokens"
        action={
          manage ? (
            <Action
              label="Create key"
              to={content.create}
              tone="primary"
              size="md"
              icon="start"
            />
          ) : undefined
        }
      >
        {content.empty.line}
      </StateMessage>
    );
  return <ActiveKeys content={content} openRow={openRow} manage={manage} />;
}
