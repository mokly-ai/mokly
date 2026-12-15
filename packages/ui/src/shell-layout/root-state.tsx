/**
 * The state that takes a viewer root's place while it has no shell to show:
 * the catalogue loads, cannot be loaded, or needs a compatible viewer, or the
 * requested view is unavailable.
 */

import type { Ref } from "react";

import { EmptyState, type EmptyStateRoot } from "../empty-state/empty-state.js";

/** What a viewer root shows while it has no shell to show. */
export type RootStateKind =
  | {
      state: "loading";
      /** Receives the state, which the host focuses after Try again. */
      focusRef?: Ref<HTMLDivElement> | undefined;
    }
  | { state: "failed"; onRetry: () => void }
  | {
      state: "version";
      /** The headline, which the host's error report shares. */
      message: string;
      /**
       * Reloads the page. With it, the state offers Reload and carries
       * `data-mokly-version-error`, as the standalone shell's state does.
       */
      onReload?: (() => void) | undefined;
    }
  | { state: "unavailable" };

/**
 * The state that takes a viewer root's place: the catalogue loads, cannot be
 * loaded, or needs a compatible viewer, or the requested view is unavailable.
 */
export function RootState(props: RootStateKind & { root: EmptyStateRoot }) {
  const { root } = props;
  switch (props.state) {
    case "loading":
      return (
        <EmptyState
          body="Loading catalogue…"
          busy
          focusRef={props.focusRef}
          root={root}
        />
      );
    case "failed":
      return (
        <EmptyState
          action={{ label: "Try again", onClick: props.onRetry }}
          role="alert"
          root={root}
          title="The catalogue could not be loaded"
        />
      );
    case "version":
      return (
        <EmptyState
          action={
            props.onReload === undefined
              ? undefined
              : { label: "Reload", onClick: props.onReload }
          }
          mark={
            props.onReload === undefined
              ? undefined
              : "data-mokly-version-error"
          }
          role="alert"
          root={root}
          title={props.message}
        />
      );
    case "unavailable":
      return (
        <EmptyState role="alert" root={root}>
          The requested view is unavailable.
        </EmptyState>
      );
  }
}
