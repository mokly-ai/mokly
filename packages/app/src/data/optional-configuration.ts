import type { Configuration } from "../api/types";

import { useConfiguration } from "./configuration-provider";

/** The optional configurations whose screens say that they open soon. */
type OptionalConfiguration = keyof Pick<Configuration, "github" | "billing">;

/**
 * What the page's configuration answer says of one optional configuration.
 * Only an explicit `false` of a settled answer says that it opens soon. After
 * a failed read it counts as open, so the API's refusal is the only word on a
 * configuration that the page could not read.
 */
export type Opening = "waiting" | "opens-soon" | "open";

/** Learn before a press or a read whether one optional configuration is there. */
export function useOpening(name: OptionalConfiguration): Opening {
  const answer = useConfiguration();
  if (answer.status === "loading") return "waiting";
  return answer.status === "ready" && answer.value[name] === false
    ? "opens-soon"
    : "open";
}
