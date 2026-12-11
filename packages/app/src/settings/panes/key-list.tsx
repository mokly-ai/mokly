import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import { accessLines } from "../../api/scopes";
import type { Area } from "../../api/scopes";
import type { ApiKey } from "../../api/types";
import { Action } from "../../components/action";
import { Section } from "../../components/page-parts";
import { NoteRowPlaceholder } from "../../components/placeholder-rows";
import { ControlPlaceholder } from "../../components/placeholders";
import { RowMenu } from "../row-menu";

import { KeyRevokeModal } from "./key-revoke";
import { endsLine, usedLine } from "./key-words";
import { MenuTriggerPlaceholder } from "./row-placeholders";

/**
 * The parts that both API key panes draw: the list of active keys under its
 * heading, one row for each key, and the list's wait. The project pane and
 * the personal pane each read their own keys and name their own states.
 */

/**
 * The control that makes another key: the section's own action beside the
 * heading, or the empty state's one way forward.
 */
export function CreateKey({
  prominent = false,
  onPress,
}: {
  prominent?: boolean;
  onPress: () => void;
}) {
  return (
    <Action
      label="Create key"
      tone={prominent ? "primary" : "secondary"}
      size={prominent ? "md" : "sm"}
      icon="start"
      onPress={onPress}
      testID="new-key"
    />
  );
}

/**
 * One API key: its name, the start of its secret, what it may do, the
 * projects that limit a personal key, how long it lasts and when it was last
 * used, with revoking behind one three-dot trigger. Revoking is asked over
 * the row in a modal, and a revoked key leaves the list.
 */
export function KeyRow({
  apiKey,
  areas,
  limit,
  now,
  revoke,
  onRevoked,
}: {
  apiKey: ApiKey;
  /** The areas the pane's keys reach, in the words its rows use. */
  areas: readonly Area[];
  /** The line naming the projects that limit a personal key. */
  limit?: string;
  now: Date;
  revoke: (keyId: string) => Promise<void>;
  onRevoked: () => void;
}) {
  const [revoking, setRevoking] = useState(false);
  const close = useCallback(() => setRevoking(false), []);
  return (
    <div className="fo-note">
      <div className="fo-note-actions">
        <div className="fo-note-facts">
          <div className="fo-note-head">
            <span className="fo-note-title">{apiKey.name}</span>
          </div>
          <code className="mono-value">{apiKey.prefix + "…"}</code>
          <span className="fo-note-detail">
            {accessLines(apiKey.scopes, areas).join(" · ")}
          </span>
          {limit !== undefined && (
            <span className="fo-note-detail">{limit}</span>
          )}
          <span className="fo-note-detail numeric">
            {endsLine(apiKey.expiresAt, now) +
              " · " +
              usedLine(apiKey.lastUsedAt, now)}
          </span>
        </div>
        <RowMenu
          label={"Actions for " + apiKey.name}
          title={apiKey.name}
          testID={"key-actions-" + apiKey.id}
          entries={[
            {
              id: "revoke",
              label: "Revoke",
              danger: true,
              onPress: () => setRevoking(true),
              testID: "revoke-" + apiKey.id,
            },
          ]}
        />
      </div>
      {revoking && (
        <KeyRevokeModal
          apiKey={apiKey}
          revoke={revoke}
          onClose={close}
          onRevoked={onRevoked}
        />
      )}
    </div>
  );
}

/** The width in px of Create key at the section action's size. */
const createKeyWidth = 109;

/** The active keys under their heading, with the control that makes another. */
export function ActiveKeys({
  onCreate,
  children,
}: {
  onCreate: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fo-stack">
      <Section title="Active keys" action={<CreateKey onPress={onCreate} />}>
        {children}
      </Section>
    </div>
  );
}

/**
 * The keys while they are read. Only a list with a key shows the heading and
 * the section's control, so both wait in their own places, and one
 * placeholder row stands for the keys, with a bar for each of its lines and a
 * placeholder for the row's menu.
 */
export function KeysWait() {
  return (
    <div className="fo-stack">
      <Section
        title={{ bar: "6em" }}
        action={<ControlPlaceholder size="sm" width={createKeyWidth} />}
      >
        <NoteRowPlaceholder
          lines={["mono-value", "fo-note-detail", "fo-note-detail numeric"]}
          end={<MenuTriggerPlaceholder />}
        />
      </Section>
    </div>
  );
}
