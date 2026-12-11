import { Input } from "../../../entries/design/input.mockup";
import { MultiSelect } from "../../../entries/design/multi-select.mockup";
import { Selector } from "../../../entries/design/selector.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { copyRefused, exampleKey, keyEnds } from "../../../fixtures/api-keys";
import { workspace } from "../../../fixtures/product";
import { fieldRefusals } from "../../../fixtures/product-states";
import type { Area, Scope } from "../../../fixtures/scopes";
import { levelChoices, levelOf, levelWords } from "../../../fixtures/scopes";
import { Action } from "../page-parts";

import { SettingsModal } from "./settings-modal";

/** A registered selector's choice, from one value and its words. */
function choice(value: string, label: string) {
  return { value, label };
}

/**
 * What the key may do, one area at a time: each area's choice holds its level,
 * from no access to reading and changing it, within the scopes this kind of
 * key may hold. Two columns on a wide surface, one on a phone.
 */
function AccessFields({
  areas,
  allowed,
  chosen,
  disabled,
}: {
  areas: readonly Area[];
  allowed: readonly Scope[];
  chosen: readonly Scope[];
  disabled: boolean;
}) {
  return (
    <div className="fo-two-columns">
      {areas.map((area) => (
        <Selector
          key={area.read}
          moklyInstance={"key-access-" + area.read.split(":")[0]}
          label={area.label}
          value={levelOf(area, chosen)}
          options={levelChoices(area, allowed).map((level) =>
            choice(level, levelWords(area, level)),
          )}
          {...(disabled ? { disabled } : {})}
        />
      ))}
    </div>
  );
}

/** What one kind of key asks its creator for, and where Cancel returns. */
export type KeyForm = {
  title: string;
  pane: string;
  /** The shape of a name, shown in the empty field. */
  placeholder: string;
  /** The name the reader typed, which a write and its refusal keep. */
  typed: string;
  areas: readonly Area[];
  allowed: readonly Scope[];
  /** The levels the form starts with. */
  chosen: readonly Scope[];
  /**
   * The projects that a personal key is limited to, by their ids, or nothing
   * for a kind of key that no project limit applies to. An empty list reaches
   * every project.
   */
  projects?: readonly string[];
};

/**
 * Creating a key asks its name, how long it lasts, for a personal key the
 * projects it is limited to, and what it may do. The same modal reveals the secret
 * once the key exists, because the reader is still in the operation they
 * started. While the write runs, every field keeps what the reader chose and
 * waits disabled, and Create key carries the wait.
 */
export function KeyCreateModal({
  form,
  working = false,
  refused = false,
}: {
  form: KeyForm;
  working?: boolean;
  refused?: boolean;
}) {
  const disabled = working ? { disabled: true } : {};
  return (
    <SettingsModal
      title={form.title}
      instance="key-create"
      actions={<Action label="Cancel" tone="quiet" size="sm" to={form.pane} />}
    >
      <div className="fo-form">
        <Input
          label="Key name"
          name="key-name"
          type="text"
          value={working || refused ? form.typed : ""}
          placeholder={form.placeholder}
          {...disabled}
          // The registered input refuses an `undefined` value, so a name
          // that was not refused leaves the prop out.
          {...(refused ? { error: fieldRefusals.keyName } : {})}
        />
        <Selector
          moklyInstance="key-ends"
          label="Expires"
          value={keyEnds.chosen}
          options={keyEnds.choices.map((end) => choice(end, end))}
          {...disabled}
        />
        {form.projects !== undefined && (
          // The registered multi-select has no disabled form, and a personal
          // key's write is not drawn, so the field always waits for a choice.
          <MultiSelect
            moklyInstance="key-projects"
            label="Project access"
            values={[...form.projects]}
            options={workspace.projects.map((project) =>
              choice(project.id, project.name),
            )}
            placeholder="Search projects…"
            hint="Leave empty for all projects."
          />
        )}
        <AccessFields
          areas={form.areas}
          allowed={form.allowed}
          chosen={form.chosen}
          disabled={working}
        />
        <div>
          <Action
            label={working ? "Creating…" : "Create key"}
            tone="primary"
            size="md"
            icon="start"
            busy={working ? "Creating key" : undefined}
          />
        </div>
      </div>
    </SettingsModal>
  );
}

/**
 * The one render of a new key's secret, and the only chance to take it. A
 * browser that would not take it on the clipboard leaves the secret on screen
 * and says how to copy it by hand; nothing was sent, so there is no reference.
 */
export function KeyRevealModal({
  name,
  pane,
  copied,
}: {
  name: string;
  pane: string;
  copied: boolean;
}) {
  const copy = <Action label="Copy key" tone="primary" size="md" />;
  return (
    <SettingsModal
      title="Save your key"
      description="Copy it now. You can view this secret only once."
      instance="key-reveal"
    >
      <div className="fo-note">
        <div className="fo-note-head">
          <span className="fo-note-title">{name}</span>
        </div>
        <code className="fo-secret">{exampleKey}</code>
        {copied ? (
          <div>{copy}</div>
        ) : (
          <WriteFailure
            moklyInstance="copy-key-failure"
            cause={copyRefused.key}
            control={copy}
          />
        )}
      </div>
      <div className="fo-panel-foot">
        <Action label="Done" tone="quiet" size="md" to={pane} />
      </div>
    </SettingsModal>
  );
}

/**
 * Revoking is asked over the row it belongs to, so the reader keeps sight of
 * which key they are answering for. While the write runs, Revoke key carries
 * the wait and Keep key waits disabled.
 */
export function KeyRevokeModal({
  name,
  pane,
  working,
}: {
  name: string;
  pane: string;
  working: boolean;
}) {
  return (
    <SettingsModal title={"Revoke " + name + "?"} instance="key-revoke">
      <span className="fo-note-detail">
        Anything that uses this key stops working.
      </span>
      <div className="review-inline">
        <Action
          label={working ? "Revoking…" : "Revoke key"}
          tone="danger"
          size="md"
          busy={working ? "Revoking key" : undefined}
        />
        <Action
          label="Keep key"
          tone="quiet"
          size="md"
          to={pane}
          disabled={working}
        />
      </div>
    </SettingsModal>
  );
}
