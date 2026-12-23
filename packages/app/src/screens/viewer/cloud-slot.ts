import { useEffect } from "react";

import type { Project } from "../../api/types";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { canWake, cloudMachine } from "../../viewer/cloud-machine";
import type { CloudStatusInput } from "../../viewer/cloud-status";
import type { ViewerEntry } from "../../viewer/entry";

import type { ViewerCatalogue } from "./viewer-catalogue";

/**
 * The status of the cloud machine behind the open reference, or none without
 * a machine. Its popover closes when the machine goes away, so a machine that
 * comes back opens nothing by itself.
 */
export function useCloudSlot(
  viewed: { entry: ViewerEntry; project: Pick<Project, "repository"> },
  { shown }: Pick<ViewerCatalogue, "shown">,
  agent: Pick<ViewerAgent, "access" | "paused">,
  onOpen: (open: boolean) => void,
): CloudStatusInput | undefined {
  const machine = cloudMachine(viewed.entry, viewed.project.repository, shown);
  const gone = machine === undefined;
  useEffect(() => {
    if (gone) onOpen(false);
  }, [gone, onOpen]);
  return machine && { machine, canWake: canWake(agent.access, agent.paused) };
}
