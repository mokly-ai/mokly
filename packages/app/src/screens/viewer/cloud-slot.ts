import { useEffect } from "react";

import type { Project } from "../../api/types";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { canWake, cloudMachine } from "../../viewer/cloud-machine";
import type { CloudStatusInput } from "../../viewer/cloud-status";
import type { ViewerEntry } from "../../viewer/entry";
import type { ViewSandboxStage } from "../../viewer/view-sandbox";

import type { ViewerCatalogue } from "./viewer-catalogue";

/**
 * The status of the cloud machine behind the open reference, or none without
 * a machine. `behind` is a view sandbox behind stored screens: the prop
 * edit's of the stage's commit, else the head's. Its popover closes when the
 * machine goes away, so a machine that comes back opens nothing by itself.
 */
export function useCloudSlot(
  viewed: { entry: ViewerEntry; project: Pick<Project, "repository"> },
  { shown }: Pick<ViewerCatalogue, "shown">,
  agent: Pick<ViewerAgent, "access" | "paused" | "refused">,
  onOpen: (open: boolean) => void,
  behind?: ViewSandboxStage,
): CloudStatusInput | undefined {
  const { entry, project } = viewed;
  const machine = cloudMachine(entry, project.repository, shown, behind);
  const gone = machine === undefined;
  useEffect(() => {
    if (gone) onOpen(false);
  }, [gone, onOpen]);
  return machine && { machine, canWake: canWake(agent) };
}
