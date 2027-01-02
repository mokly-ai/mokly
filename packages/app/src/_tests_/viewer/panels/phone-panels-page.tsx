import { ToastProvider } from "@firna/ui/toast";
import { useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

import type { CatalogueReadModel } from "@mokly/model";

import index from "../../../../../../docs/protocol/fixtures/catalogue.json";
import { api } from "../../../api/client";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { ResourceInvalidationProvider } from "../../../data/resource-invalidation";
import { MoreSheet } from "../../../screens/viewer/more-menu";
import { ViewerPanelHost } from "../../../screens/viewer/panel-host";
import type { PanelInput } from "../../../screens/viewer/panel-host";
import type { SlotInput } from "../../../screens/viewer/slots";
import { SessionProvider } from "../../../session/context";
import { KeyCreateModal } from "../../../settings/panes/key-create";
import { personalKey } from "../../../settings/panes/key-kinds";
import { AppTheme } from "../../../theme/provider";
import { AttachmentView } from "../../../viewer/agent/attachment-view";
import { barPlacement } from "../../../viewer/bar";
import { ViewerPanel } from "../../../viewer/panel";
import { isPaletteTab } from "../../../viewer/panels/palette-tabs";
import { ProjectListScope } from "../../../viewer/panels/project-list";
import { PresenceMenuBody } from "../../../viewer/presence-menu";
import type { PanelId } from "../../../viewer/selection";
import { NewThreadBox } from "../../../viewer/threads/new-thread";
import { ThreadSheet } from "../../../viewer/threads/row-menu";
import type { ProjectThreads } from "../../../viewer/threads/scope";
import { noContext } from "../agent/context-fixture";
import { building } from "../stage-view-fixtures";

import { answer, catalogue, reader, threads } from "./phone-panels-data";

/*
 * The page of `app-panels-phone.spec.ts`: one panel of the viewer, or one
 * question of the settings, over the API's answers in `phone-panels-data.ts`.
 * The hash of the address names the panel.
 */

const nothing = () => undefined;
const selection = {
  view: "all",
  viewport: "both",
  scheme: "light",
  search: "",
  tags: [],
} as const satisfies PanelInput["selection"];

const projectThreads: ProjectThreads = {
  state: { status: "ready", value: threads },
  listReads: 1,
  failures: new Map(),
  refresh: nothing,
  put: nothing,
  change: nothing,
  control: undefined,
  setControl: nothing,
};

/** The panels that the viewer's own host opens, the palette's tabs too. */
function Hosted({ first }: { first: PanelId }) {
  const [panel, setPanel] = useState(first);
  return (
    <ViewerPanelHost
      panel={panel}
      project={building}
      workspaceId="workspace"
      publicationId="p0"
      publicationRef={{ kind: "branch", name: "main" }}
      refLabel="main"
      shareTarget="/acme/website/branches/main"
      live={false}
      selection={{ ...selection, tags: [] }}
      defaults={{ scheme: "light" }}
      comparable
      onClose={nothing}
      onFollow={nothing}
      onSelectScreen={nothing}
      threads={{
        threads: projectThreads,
        defaultBranch: "main",
        shown: undefined,
        canOpen: true,
      }}
      palette={{
        tabHref: (tab) => "#" + tab,
        onTab: (tab) => isPaletteTab(tab) && setPanel(tab),
        screens: {
          status: "ready",
          index: catalogue(index as unknown as CatalogueReadModel),
        },
        onSelectScreen: nothing,
        actions: {
          newThread: nothing,
          share: nothing,
          view: "all",
          comparable: true,
          onView: nothing,
          projects: nothing,
          settings: nothing,
          scheme: "light",
          onTheme: nothing,
          feedback: nothing,
          signOut: nothing,
        },
      }}
    />
  );
}

/** More's rows with every action of the compact bar. */
const more = {
  project: building,
  workspace: "Acme",
  placement: barPlacement(true),
  shareable: true,
  onPanel: nothing,
  onMoreOpen: nothing,
  account: {
    onSettings: nothing,
    onSignOut: nothing,
    onSignIn: nothing,
    onLeave: nothing,
  },
} as unknown as SlotInput;

const [thread] = threads;
const people = threads.map(({ id, title }) => ({
  id,
  name: title.replace("thread", "person"),
  color: 1 as const,
  place: "Home",
}));

/** A tall picture, which the larger view draws at its greatest height. */
function picture(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 1600;
  const context = canvas.getContext("2d");
  context?.fillRect(0, 0, 800, 1600);
  return canvas.toDataURL();
}

const threadWrites = { projectId: building.id, threads: projectThreads };

/** The panels that stand outside the viewer's panel host. */
const panels: Readonly<Record<string, () => ReactNode>> = {
  more: () => (
    <MoreSheet
      input={more}
      reader={{ name: "Jo", email: "jo@example.com" } as never}
    />
  ),
  presence: () => (
    <ViewerPanel id="presence" title="People here" onClose={nothing}>
      <PresenceMenuBody
        target={{ kind: "people", ids: people.map(({ id }) => id) }}
        people={people}
        actions={{ onPerson: nothing, onGoTo: nothing, onFollow: nothing }}
        sheet
      />
    </ViewerPanel>
  ),
  "thread-menu": () => (
    <ThreadSheet thread={thread!} kind="menu" writes={threadWrites} />
  ),
  "thread-branch": () => (
    <ThreadSheet thread={thread!} kind="branch" writes={threadWrites} />
  ),
  "new-thread": () => (
    <NewThreadBox
      project={building}
      defaultBranch="main"
      access={{
        kind: "can-start",
        owner: true,
        signInRequired: false,
        spent: null,
      }}
      readerId={reader.id}
      kept={undefined}
      onClose={nothing}
      onCreated={nothing}
      onSpent={nothing}
      exits={{
        openBilling: nothing,
        openAgents: nothing,
        recheckSpent: nothing,
      }}
      context={noContext}
    />
  ),
  "agent-picture": () => (
    <AttachmentView
      attachment={
        { attachmentId: "a", name: "tall.png", sizeBytes: 2048 } as never
      }
      thumbnail={{ address: picture(), width: 800, height: 1600 }}
      read={() => new Promise(nothing)}
      onClose={nothing}
    />
  ),
  "create-key": () => (
    <KeyCreateModal
      kind={personalKey}
      projects={[{ value: "a", label: "Website" }]}
      create={() => new Promise(nothing)}
      onClose={nothing}
      onCreated={nothing}
    />
  ),
};

api.use({ onRequest: ({ request }) => answer(request.url) });
document.documentElement.dataset.colorScheme ??= "light";

const name = window.location.hash.slice(1);
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <AppTheme>
      <ToastProvider placement="bottom-center">
        <ConfigurationProvider>
          <SessionProvider>
            <ResourceInvalidationProvider>
              <ProjectListScope reader={reader.id}>
                {panels[name]?.() ?? <Hosted first={name as PanelId} />}
              </ProjectListScope>
            </ResourceInvalidationProvider>
          </SessionProvider>
        </ConfigurationProvider>
      </ToastProvider>
    </AppTheme>,
  );
