import { useCallback, useState } from "react";

import type { CreateProjectApiKey, Project } from "../../api/types";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import {
  createProjectKey,
  listProjectKeys,
  revokeProjectKey,
} from "../../data/api-keys";
import { useResource } from "../../data/use-resource";

import { KeyCreateModal } from "./key-create";
import type { KeyRequest } from "./key-create";
import { isProjectKeyScope, projectKey } from "./key-kinds";
import { ActiveKeys, CreateKey, KeyRow, KeysWait } from "./key-list";
import { activeKeys } from "./key-words";

/** What a project key is created with: the form's choice, for one project. */
function projectKeyInput(request: KeyRequest): CreateProjectApiKey {
  return {
    name: request.name,
    scopes: request.scopes.filter(isProjectKeyScope),
    expiresIn: request.expiresIn,
  };
}

/**
 * The keys that this project's CI and scripts use, and the one control that
 * makes another. A project key acts for the project, not for the person who
 * made it, so it keeps working when they leave. Only a project admin lists,
 * makes and revokes them, so the registry shows this pane to project admins
 * only. Creating a key, revealing its secret and revoking one are questions
 * the pane asks in a modal over itself, so the list keeps its place while the
 * reader answers.
 */
export function ProjectKeysPane({ project }: { project: Project }) {
  const keys = useResource(
    () => listProjectKeys(project.id),
    "project-keys:" + project.id,
  );
  const [creating, setCreating] = useState(false);
  const closeCreate = useCallback(() => setCreating(false), []);
  const open = useCallback(() => setCreating(true), []);
  const revoke = useCallback(
    (keyId: string) => revokeProjectKey(project.id, keyId),
    [project.id],
  );
  const create = useCallback(
    (request: KeyRequest) =>
      createProjectKey(project.id, projectKeyInput(request)),
    [project.id],
  );
  // The create modal sits beside the list rather than inside it: making a key
  // reloads the list, and the modal must outlive that reload to show the
  // secret.
  return (
    <>
      <PaneResource
        resource={keys.state}
        waiting={
          <Pending
            label="Loading project API keys"
            labelMode="screen-reader-only"
          >
            <KeysWait />
          </Pending>
        }
        failure="API keys couldn’t load"
        onRetry={keys.reload}
      >
        {(items) => {
          const now = new Date();
          const active = activeKeys(items, now);
          return active.length === 0 ? (
            <StateMessage
              title="Create a project API key"
              icon="tokens"
              action={<CreateKey prominent onPress={open} />}
            >
              Use a key to publish this project from CI.
            </StateMessage>
          ) : (
            <ActiveKeys onCreate={open}>
              {active.map((key) => (
                <KeyRow
                  key={key.id}
                  apiKey={key}
                  areas={projectKey.areas}
                  now={now}
                  revoke={revoke}
                  onRevoked={keys.reload}
                />
              ))}
            </ActiveKeys>
          );
        }}
      </PaneResource>
      {creating && (
        <KeyCreateModal
          kind={projectKey}
          create={create}
          onClose={closeCreate}
          onCreated={keys.reload}
        />
      )}
    </>
  );
}
