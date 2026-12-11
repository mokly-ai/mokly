import { useCallback, useState } from "react";

import type { ApiKey, CreatePersonalApiKey } from "../../api/types";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import {
  createPersonalKey,
  listPersonalKeys,
  revokePersonalKey,
} from "../../data/api-keys";
import { listProjects } from "../../data/projects";
import { useResource } from "../../data/use-resource";
import { listEveryWorkspace } from "../../data/workspaces";

import { KeyCreateModal } from "./key-create";
import type { KeyRequest, ProjectChoice } from "./key-create";
import { isPersonalKeyScope, personalKey } from "./key-kinds";
import { ActiveKeys, CreateKey, KeyRow, KeysWait } from "./key-list";
import { activeKeys, projectsLine } from "./key-words";

/** The reader's keys, and the projects that a key can be limited to. */
interface PersonalKeys {
  keys: ApiKey[];
  projects: ProjectChoice[];
}

/**
 * Every personal key of the reader, and every project of the workspaces they
 * belong to. A reader in several workspaces reads each project after its
 * workspace, so two projects with one name stay apart.
 */
async function readPersonalKeys(): Promise<PersonalKeys> {
  const [keys, workspaces] = await Promise.all([
    listPersonalKeys(),
    listEveryWorkspace(),
  ]);
  const groups = await Promise.all(
    workspaces.map(async (workspace) => ({
      workspace,
      projects: await listProjects(workspace.id),
    })),
  );
  const projects = groups.flatMap(({ workspace, projects: listed }) =>
    listed.map((project) => ({
      value: project.id,
      label:
        groups.length > 1
          ? workspace.name + " / " + project.name
          : project.name,
    })),
  );
  return { keys, projects };
}

/**
 * What a personal key is created with: the form's choice, never making keys,
 * and a list of projects only where the reader chose some, because a key
 * without a list reaches every project of its user.
 */
function personalKeyInput(request: KeyRequest): CreatePersonalApiKey {
  return {
    name: request.name,
    scopes: request.scopes.filter(isPersonalKeyScope),
    expiresIn: request.expiresIn,
    ...(request.projectIds.length > 0
      ? { projectIds: request.projectIds }
      : {}),
  };
}

/**
 * The reader's own keys, and the one control that makes another. A personal
 * key acts as the reader, within the access chosen when it was made, in every
 * project they can open or in the ones it is limited to, so it stops working
 * where they lose access.
 */
export function PersonalKeysPane() {
  const read = useResource(readPersonalKeys, "personal-keys");
  // The projects the open create modal offers, held from the moment it
  // opened, so a reload of the list never takes the modal or its secret away.
  const [creating, setCreating] = useState<
    readonly ProjectChoice[] | undefined
  >(undefined);
  const closeCreate = useCallback(() => setCreating(undefined), []);
  return (
    <>
      <PaneResource
        resource={read.state}
        waiting={
          <Pending
            label="Loading personal API keys"
            labelMode="screen-reader-only"
          >
            <KeysWait />
          </Pending>
        }
        failure="API keys couldn’t load"
        onRetry={read.reload}
      >
        {({ keys, projects }) => {
          const now = new Date();
          const active = activeKeys(keys, now);
          const names = new Map(projects.map((p) => [p.value, p.label]));
          const open = () => setCreating(projects);
          return active.length === 0 ? (
            <StateMessage
              title="Create a personal API key"
              icon="tokens"
              action={<CreateKey prominent onPress={open} />}
            >
              It acts as you, with the access you choose.
            </StateMessage>
          ) : (
            <ActiveKeys onCreate={open}>
              {active.map((key) => (
                <KeyRow
                  key={key.id}
                  apiKey={key}
                  areas={personalKey.areas}
                  limit={projectsLine(key.projectIds, names)}
                  now={now}
                  revoke={revokePersonalKey}
                  onRevoked={read.reload}
                />
              ))}
            </ActiveKeys>
          );
        }}
      </PaneResource>
      {creating !== undefined && (
        <KeyCreateModal
          kind={personalKey}
          projects={creating}
          create={(request) => createPersonalKey(personalKeyInput(request))}
          onClose={closeCreate}
          onCreated={read.reload}
        />
      )}
    </>
  );
}
