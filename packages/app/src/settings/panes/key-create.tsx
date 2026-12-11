import { ComboboxMultiSelect, DropdownSelector } from "@firna/ui/dropdown";
import { useCallback, useState } from "react";

import type { ApiKeyCreated, KeyEnd, Scope } from "../../api/types";
import { Action } from "../../components/action";
import { Field } from "../../components/field";
import { formFailure } from "../../components/form-failure";
import { useCompact } from "../../layout/viewport";
import { SettingsModal } from "../modal";
import { useWrite } from "../write";

import { AccessFields, chosenScopes, startingLevels } from "./key-access";
import { defaultKeyEnd, keyEndOf, keyEnds } from "./key-kinds";
import type { KeyKind } from "./key-kinds";
import { KeyReveal } from "./key-reveal";

/** What the form asks for a new key, before its kind narrows the scopes. */
export interface KeyRequest {
  name: string;
  scopes: Scope[];
  expiresIn: KeyEnd;
  /** The projects that limit a personal key; empty for every project. */
  projectIds: string[];
}

/** One project that a personal key can be limited to. */
export interface ProjectChoice {
  value: string;
  label: string;
}

/**
 * Creating a key asks its name, how long it lasts, for a personal key the
 * projects it is limited to, and what it may do. The same modal reveals the
 * secret once the key exists, because the reader is still in the operation
 * they started. What the reader chose belongs to the modal rather than to the
 * settings drafts: declining it, with Cancel, Escape or a press outside,
 * discards it. While the write runs, every field keeps what the reader chose
 * and waits, Create key carries the wait, and nothing closes the modal. The
 * package's multi-select has no disabled form, so the projects field stays
 * open while the write runs; the write sends what the field held when it
 * started.
 */
export function KeyCreateModal({
  kind,
  projects,
  create,
  onClose,
  onCreated,
}: {
  kind: KeyKind;
  /** The projects a personal key may be limited to; nothing for other kinds. */
  projects?: readonly ProjectChoice[];
  create: (request: KeyRequest) => Promise<ApiKeyCreated>;
  onClose: () => void;
  onCreated: () => void;
}) {
  const compact = useCompact();
  const [name, setName] = useState("");
  const [expiresIn, setExpiresIn] = useState<KeyEnd>(defaultKeyEnd);
  const [levels, setLevels] = useState(() => startingLevels(kind));
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [created, setCreated] = useState<ApiKeyCreated | undefined>(undefined);
  const creation = useWrite(onCreated, name.trim().length > 0);
  const submit = useCallback(
    () =>
      void creation.run(async () => {
        const scopes = chosenScopes(kind, levels);
        setCreated(
          await create({ name: name.trim(), scopes, expiresIn, projectIds }),
        );
      }),
    [create, creation, expiresIn, kind, levels, name, projectIds],
  );
  const failure = formFailure(creation, { "validation-failed": "name" });

  if (created)
    return (
      <SettingsModal
        title="Save your key"
        description="Copy it now. You can view this secret only once."
        onClose={onClose}
        dismissible={false}
        testID="create-key-modal"
      >
        <KeyReveal created={created} onDone={onClose} />
      </SettingsModal>
    );
  return (
    <SettingsModal
      title={kind.title}
      onClose={onClose}
      dismissible={!creation.working}
      actions={
        <Action
          label="Cancel"
          tone="quiet"
          size="sm"
          disabled={creation.working}
          onPress={onClose}
          testID="cancel-key"
        />
      }
      testID="create-key-modal"
    >
      <div className="fo-form">
        <Field
          label="Key name"
          name="key-name"
          type="text"
          value={name}
          onChange={setName}
          placeholder={kind.placeholder}
          autoFocus
          disabled={creation.working}
          error={failure.on("name")}
        />
        <DropdownSelector
          label="Expires"
          triggerLabel="Expires"
          value={expiresIn}
          options={keyEnds.map((end) => ({ ...end }))}
          variant="field"
          size={compact ? "lg" : "md"}
          searchable
          readOnly={creation.working}
          onValueChange={(value) => {
            const end = keyEndOf(value);
            if (end !== undefined) setExpiresIn(end);
          }}
          testID="key-ends"
        />
        {projects !== undefined && (
          <ComboboxMultiSelect
            label="Project access"
            values={projectIds}
            options={projects.map((project) => ({ ...project }))}
            placeholder="Search projects…"
            hint="Leave empty for all projects."
            onChange={setProjectIds}
            size={compact ? "lg" : "md"}
            testID="key-projects"
          />
        )}
        <AccessFields
          kind={kind}
          levels={levels}
          onChange={(area, level) =>
            setLevels((held) => ({ ...held, [area.read]: level }))
          }
          readOnly={creation.working}
        />
        <div>
          {failure.around(
            <Action
              label={failure.label("Create key", "Creating…")}
              tone="primary"
              size="md"
              icon="start"
              write={creation}
              operation="Creating key"
              onPress={submit}
              testID="create-key"
            />,
          )}
        </div>
      </div>
    </SettingsModal>
  );
}
