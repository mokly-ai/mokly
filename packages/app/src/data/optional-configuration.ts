import type { Configuration } from "../api/types";

import { useConfiguration } from "./configuration-provider";

/** The optional configurations whose screens say that they open soon. */
type OptionalConfiguration = keyof Pick<Configuration, "github" | "billing">;

/**
 * Whether the page's configuration answer says that one optional configuration
 * opens soon, which a screen then says before a press or a read. Only an
 * explicit `false` says it. Until the answer comes, and after its read failed,
 * the screen works as if the configuration is there, and the API's refusal
 * says it, so no screen depends on this read.
 */
export function useOpensSoon(name: OptionalConfiguration): boolean {
  const answer = useConfiguration();
  return answer.status === "ready" && answer.value[name] === false;
}
