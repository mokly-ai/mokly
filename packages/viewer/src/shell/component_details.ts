/**
 * The prop schema and the controls of components that the routed page
 * renders. Each lives in the detail file of the component's family, which
 * the route itself does not load, so an editor asks for it here.
 */

import { useEffect, useRef } from "react";

import { detailKey, type DetailRequest } from "../catalogue/detail_fences.js";
import type { VisualProps } from "../catalogue/scoped_types.js";

import { useExtraDetails } from "./data_context.js";
import type { DetailDelivery } from "./data_requests.js";
import { useShellStore } from "./store_context.js";

/** What an edit form needs of a component beside an instance's own props. */
export type ComponentSchema = Omit<VisualProps, "props">;

/** A component's schema, or how its detail stands; none for an unknown component. */
export type ComponentSchemaState =
  | { status: "ready"; schema: ComponentSchema }
  | Exclude<DetailDelivery, { status: "ready" }>
  | undefined;

/**
 * Load the details of these components while the caller asks for them. A
 * publication drops the held details, so the last schema of a component
 * stays until the new one arrives, and an open form keeps its fields.
 */
export function useComponentSchemas(
  paths: readonly string[],
): (path: string) => ComponentSchemaState {
  const { components } = useShellStore().catalogue.publicModel;
  const extra = useExtraDetails();
  const key = JSON.stringify([...new Set(paths)].sort());
  const want = extra?.want;
  useEffect(() => {
    const wanted = JSON.parse(key) as string[];
    want?.(wanted.map((path): DetailRequest => ({ path })));
  }, [key, want]);
  useEffect(() => () => want?.([]), [want]);
  const known = useRef(new Map<string, ComponentSchema>());
  return (path) => {
    const component = components.find((candidate) => candidate.path === path);
    if (!component || !extra) return undefined;
    if (component.props.status === "ready") {
      const { props: _props, ...schema } = component.props.value;
      known.current.set(path, schema);
      return { status: "ready", schema };
    }
    const schema = known.current.get(path);
    if (schema) return { status: "ready", schema };
    const request = detailKey({ path });
    return extra.failed.has(request)
      ? { status: "failed", retry: () => extra.retry([request]) }
      : { status: "loading" };
  };
}
