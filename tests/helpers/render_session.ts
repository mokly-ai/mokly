import type { AuthoringRuntime } from "../../packages/mokly/src/authoring/runtime.js";
import type { RenderSession } from "../../packages/mokly/src/authoring/runtime.js";
import type { Generation } from "../../packages/mokly/src/sidecar/bundle.js";
import { renderSession } from "../../packages/mokly/src/sidecar/render-session.js";

/** A session without a compile, for tests that only read its location. */
export function namedSession(
  runtime: AuthoringRuntime,
  location: string,
): RenderSession {
  const generation = {
    params: { sourceRoot: "/project" },
    dependencyRoots: [],
  } as unknown as Generation;
  const scope = { runtime, exports: {}, folder: "" } as Parameters<
    typeof renderSession
  >[3];
  return renderSession(
    generation,
    { viewport: "desktop", colorScheme: "light" },
    location,
    scope,
  );
}
