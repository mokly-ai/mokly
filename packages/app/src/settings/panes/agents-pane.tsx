import { useCallback } from "react";

import type { AgentLoginKind, User } from "../../api/types";
import {
  listAccountAgentLogins,
  removeAccountAgentLogin,
  setAccountAgentLogin,
} from "../../data/agent-logins";
import { getAgentFavourites, listAgentModels } from "../../data/agent-models";
import type { AgentChoice, AgentModels } from "../../data/agent-models";
import { useConfiguration } from "../../data/configuration-provider";
import {
  saveFavourites,
  useFavouritesSaves,
} from "../../data/favourites-saves";
import type { FavouritesSave } from "../../data/favourites-saves";
import { useInvalidateResources } from "../../data/resource-invalidation";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { favouritesScope } from "../../viewer/agent/use-agent-models";

import { FavouritesSection, FavouritesWait } from "./agents-favourites";
import { accountLogin } from "./agents-forms";
import { AgentLogins, LoginsWait } from "./agents-logins";
import type { PaneAnswer } from "./agents-logins";
import { jointRead, loginsAnswer, readAs } from "./agents-read";
import type { LoginScope } from "./agents-rows";

/**
 * The member's own Agents pane: their logins, which their turns use first,
 * and, where the deployment runs branch sandboxes, the Favourites section
 * under them. The pane then reads its logins, the favourites and the model
 * list together, with one wait and one failed read.
 */

/** What the member's own pane says of its logins. */
const personalIntro = "Your sessions use these first.";

/** What the Favourites section shows: the model list and the favourites. */
interface Favourites {
  list: AgentModels;
  saved: AgentChoice[];
}

/**
 * Whether the deployment's configuration answer shows the Favourites
 * section: only where it runs branch sandboxes, because elsewhere no session
 * runs, so no model menu shows the favourites. A pending or failed answer
 * shows none, as the agent controls treat one.
 */
function useFavouritesShown(): boolean {
  const configuration = useConfiguration();
  return (
    configuration.status === "ready" &&
    configuration.value.branchSandboxes === true
  );
}

/**
 * The member's own pane. A member holds every kind of Claude login, a
 * subscription included, and a Codex API key or own endpoint, because Mokly
 * offers no ChatGPT sign-in yet. A member always acts on their own logins.
 */
export function AgentsPane({ user }: { user: User }) {
  const shown = useFavouritesShown();
  const logins = useResource(
    () => listAccountAgentLogins(),
    "agent-logins:" + user.id,
  );
  const models = useResource(listAgentModels, "agent-models", shown);
  // The pane holds each saved list from its save's answer, so it does not
  // take the scope that tells the model menus to read the favourites again.
  const favourites = useResource(
    getAgentFavourites,
    "agent-favourites:" + user.id,
    shown,
  );
  // The member's saves outlive the pane, so an opening shows the save that
  // runs, and takes its answer, also when an earlier opening started it.
  const saves = useFavouritesSaves(user.id, favourites.set);
  const invalidate = useInvalidateResources();
  // The model menus of the viewer read the favourites again, once, when a
  // save that the account took ends.
  const save = useCallback(
    (next: FavouritesSave) =>
      saveFavourites(user.id, next, () => invalidate([favouritesScope])),
    [user.id, invalidate],
  );
  const reload = () => {
    logins.reload();
    if (!shown) return;
    models.reload();
    favourites.reload();
  };
  const read: Resource<PaneAnswer<Favourites | undefined>> = shown
    ? readAs(
        jointRead(loginsAnswer(logins.state), models.state, favourites.state),
        ([answer, list, saved]) => ({ logins: answer, after: { list, saved } }),
      )
    : readAs(loginsAnswer(logins.state), (answer) => ({
        logins: answer,
        after: undefined,
      }));
  const scope: LoginScope<AgentLoginKind> = {
    whose: "your",
    kinds: {
      claude: ["subscription", "api-key", "endpoint"],
      codex: ["api-key", "endpoint"],
    },
    administers: true,
    connect: (agent, kind, pasted) =>
      setAccountAgentLogin(agent, accountLogin(kind, pasted)),
    remove: (agent) => removeAccountAgentLogin(agent),
  };
  return (
    <AgentLogins
      read={read}
      reload={reload}
      intro={personalIntro}
      scope={scope}
      after={(value) =>
        value && (
          <FavouritesSection
            list={value.list}
            saved={value.saved}
            saves={saves}
            onSave={save}
          />
        )
      }
      afterWait={shown ? <FavouritesWait /> : undefined}
    />
  );
}

/** The member's own pane while the settings scope loads. */
export function AgentsWait() {
  const shown = useFavouritesShown();
  return (
    <LoginsWait
      intro={personalIntro}
      administers
      after={shown ? <FavouritesWait /> : undefined}
    />
  );
}
