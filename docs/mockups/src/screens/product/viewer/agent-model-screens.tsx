import type { Viewport } from "@mokly/mokly";

import {
  codexChoice,
  defaultChoice,
  favourites,
} from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { keptMessage } from "../../../fixtures/agent-session";

import {
  BranchPanel,
  bothTabs,
  FinishedPanel,
  pushedHead,
} from "./agent-branch-panel";
import { FavouritesMenu } from "./agent-favourites-menu";
import type { MenuView } from "./agent-favourites-menu";
import { AgentPage } from "./agent-page";
import { SessionLog } from "./agent-panel";
import { DraftTabPanel } from "./agent-session-panels";
import { agentPath } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";

/**
 * The drawings of the composer's model menu with favourites, as
 * Conductive's model menu: Cal's favourites, All models with every model in
 * one group for each agent, and Effort. In Cal's Claude session with
 * messages, each favourite and each model of Codex opens a new Codex
 * session with the draft. A draft keeps any model and takes its agent. Each
 * is one screen component that renders in both viewports.
 */

/** The folder of the model menu's drawings beside the canonical one. */
export const modelPath = agentPath + "/model";

/** The drawings of a draft that takes Codex. */
const draftPath = agentPath + "/draft";
const draftCodexPath = draftPath + "/codex";

/**
 * Cal's Claude session after its first turn, with the model menu open over
 * the composer's face, which leads back to the session at rest.
 */
function SessionMenu({
  viewport,
  screen,
  view = "menu",
  listed = favourites,
}: {
  viewport: Viewport;
  screen: string;
  view?: MenuView;
  listed?: readonly ModelChoice[];
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{
            kind: "composer",
            composer: {
              choice: defaultChoice,
              menu: {
                open: true,
                to: agentPath,
                popover: (
                  <FavouritesMenu
                    choice={defaultChoice}
                    favourites={listed}
                    sessionAgent="Claude"
                    view={view}
                    viewport={viewport}
                  />
                ),
              },
            },
          }}
        />
      }
    />
  );
}

/**
 * The menu in Cal's Claude session: his four favourites, Opus 5.5 High
 * marked, and GPT-6.2 Sol High with the glyph of a new session, then All
 * models and Effort.
 */
// status: "ahead" (agent sessions, Claude and Codex)
export function AgentModelScreen({ viewport }: { viewport: Viewport }) {
  return <SessionMenu viewport={viewport} screen={modelPath} />;
}

/** All models open: Claude's models, then Codex's, each with the glyph. */
export function AgentModelAllScreen({ viewport }: { viewport: Viewport }) {
  return (
    <SessionMenu
      viewport={viewport}
      screen={modelPath + "/all-models"}
      view="all-models"
    />
  );
}

/** Effort open: the five efforts of Opus 5.5, High marked. */
export function AgentModelEffortScreen({ viewport }: { viewport: Viewport }) {
  return (
    <SessionMenu
      viewport={viewport}
      screen={modelPath + "/effort"}
      view="effort"
    />
  );
}

/** The menu after Cal removed every favourite: All models, then Effort. */
export function AgentModelNoFavouritesScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <SessionMenu
      viewport={viewport}
      screen={modelPath + "/no-favourites"}
      listed={[]}
    />
  );
}

/**
 * The menu in a draft tab, which has no message yet: every favourite and
 * every model stays in the tab, so no row ends with the glyph. The face
 * leads back to the draft tab at rest. `screen` is the drawing that draws
 * it: this folder's, or the draft tab's own.
 */
export function DraftMenuScreen({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={screen}
          next={{
            composer: {
              choice: defaultChoice,
              menu: {
                open: true,
                to: draftPath,
                popover: (
                  <FavouritesMenu
                    choice={defaultChoice}
                    favourites={favourites}
                    viewport={viewport}
                  />
                ),
              },
            },
          }}
        />
      }
    />
  );
}

/** The menu in a draft tab, beside the menu of a session with messages. */
export function AgentModelDraftScreen({ viewport }: { viewport: Viewport }) {
  return <DraftMenuScreen viewport={viewport} screen={modelPath + "/draft"} />;
}

/**
 * The draft tab after Cal picked GPT-6.2 Sol High: the draft takes Codex,
 * so its line says where Codex works, and its field says Message Codex.
 */
export function AgentDraftCodexScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={draftCodexPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={draftCodexPath}
          agent="Codex"
          next={{ composer: { choice: codexChoice } }}
        />
      }
    />
  );
}

/**
 * Cal picked GPT-6.2 Sol High in his Claude session with messages: a new
 * Codex session opened as a tab after his others, and his draft moved
 * into its composer. His Claude session keeps its history.
 */
export function AgentDraftCodexMovedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = draftCodexPath + "/moved";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={screen}
          agent="Codex"
          next={{ composer: { choice: codexChoice, value: keptMessage } }}
        />
      }
    />
  );
}

/**
 * Cal's Claude session right after the move: its composer is empty and
 * keeps its model, Opus 5.5 High, and the new Codex session stands as a tab
 * after his others. Neither session links to the other.
 */
export function AgentDraftCodexFirstScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = draftCodexPath + "/first-session";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <BranchPanel
          viewport={viewport}
          head={{
            ...pushedHead(screen),
            tabs: [...bothTabs, { session: "draft" }],
          }}
          under={{ kind: "composer", composer: { choice: defaultChoice } }}
        >
          <SessionLog>
            <FinishedTurn />
          </SessionLog>
        </BranchPanel>
      }
    />
  );
}
