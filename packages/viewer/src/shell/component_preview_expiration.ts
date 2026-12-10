/** Lifetime checks for live temporary preview documents. */

import { useEffect, type RefObject } from "react";

import { localFramePath } from "@mokly/frame/internal";

import type { ComponentRenderSuccess } from "../components/render_types.js";

import type { TemporaryPreviews } from "./data_context.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";

/** Report when a mounted temporary preview has been evicted by Serve. */
export function useComponentPreviewExpiration({
  onExpired,
  previews,
  temporaryPreviews,
  workspaceRef,
}: {
  onExpired(): void;
  previews: ReadonlyMap<string, ComponentRenderSuccess>;
  temporaryPreviews: TemporaryPreviews | undefined;
  workspaceRef: RefObject<HTMLElement | null>;
}): void {
  const registry = useOptionalShellFrameRegistry();
  useEffect(() => {
    const root = workspaceRef.current;
    if (!registry || !root || !previews.size || !temporaryPreviews) return;
    const controller = new AbortController();
    const check = async (session: ShellFrameSession) => {
      if (session.controller.signal.aborted) return;
      try {
        const path = registry.previewAdapter
          ? new URL(session.source, registry.baseUrl).pathname
          : localFramePath(session.element);
        const preview = [...previews.values()].find(
          (result) => path === result.previewUrl,
        );
        if (!preview) return;
        const expired = await temporaryPreviews.expired(
          preview.previewUrl,
          controller.signal,
        );
        if (
          expired &&
          !controller.signal.aborted &&
          !session.controller.signal.aborted
        )
          onExpired();
      } catch {
        return;
      }
    };
    const frames = registry
      .values()
      .filter(
        (session) =>
          session.identity.viewport &&
          session.identity.stepIndex === undefined &&
          root.contains(session.element),
      );
    const listeners = frames.map((session) => {
      const frame = session.element;
      const listener = () => void check(session);
      frame.addEventListener("load", listener);
      return { frame, listener };
    });
    return () => {
      controller.abort();
      for (const { frame, listener } of listeners)
        frame.removeEventListener("load", listener);
    };
  }, [onExpired, previews, registry, temporaryPreviews, workspaceRef]);
}
