import { types } from "node:util";

import type { BundleExports } from "./bundle-exports.js";
import { componentValues, objectValue } from "./registry-paths.js";

/** The `component` of each stories meta, with the components of its wrapper chain. */
export function storyMetaComponents(
  stories: BundleExports["stories"],
): ReadonlySet<object> {
  const components = new Set<object>();
  for (const module of Object.values(stories))
    for (const meta of [
      module.default,
      // A CSF Factories story keeps the authored meta.
      ...Object.values(module).map((story) => own(own(story, "meta"), "input")),
    ])
      for (const component of componentValues(own(meta, "component")))
        components.add(component);
  return components;
}

/** Read an authored value without a call of a getter or a proxy trap. */
function own(value: unknown, name: string): unknown {
  return objectValue(value) && !types.isProxy(value)
    ? Object.getOwnPropertyDescriptor(value, name)?.value
    : undefined;
}
