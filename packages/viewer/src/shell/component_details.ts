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

/** A component's schema, with the id of the detail file that holds it. */
export interface KnownSchema {
  detailId: string;
  schema: ComponentSchema;
}

/**
 * The schema of a component in the installed publication, or how its load
 * stands. While it loads, `last` is the schema of an earlier publication, or
 * none after a failed load, so the form shows how the new load stands. The
 * catalogue does not list a component that is `gone`. A page without detail
 * loads has no state.
 */
export type ComponentSchemaState =
  | ({ status: "ready" } & KnownSchema)
  | { status: "loading"; last: KnownSchema | undefined }
  | Extract<DetailDelivery, { status: "failed" }>
  | { status: "gone" }
  | undefined;

/**
 * Load the details of these components while the caller asks for them. A
 * publication drops the held details. The index names the detail file of each
 * component by its content, so the last schema that this page read is ready
 * whenever the index names its file, also after the load of another file failed.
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
  const known = useRef(new Map<string, KnownSchema>());
  const failed = useRef(new Set<string>());
  return (path) => {
    if (!extra) return undefined;
    const component = components.find((candidate) => candidate.path === path);
    if (!component || "variantOf" in component) return { status: "gone" };
    const { detailId } = component;
    if (component.props.status === "ready") {
      const { props: _props, ...schema } = component.props.value;
      known.current.set(path, { detailId, schema });
    }
    const last = known.current.get(path);
    if (last?.detailId === detailId) {
      failed.current.delete(path);
      return { status: "ready", ...last };
    }
    const request = detailKey({ path });
    if (!extra.failed.has(request))
      return {
        status: "loading",
        last: failed.current.has(path) ? undefined : last,
      };
    failed.current.add(path);
    return { status: "failed", retry: () => extra.retry([request]) };
  };
}
