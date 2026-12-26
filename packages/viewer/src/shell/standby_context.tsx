/**
 * The standby owner of one shell, under `standby_owner.ts`. The provider
 * tells the owner which entry the shell shows and each revision of the
 * index. The canvas tells it which frames it shows, and each frame reads the
 * screen that waits.
 */

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import type { Catalogue } from "./catalogue.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import type { ShellRoute } from "./routes.js";
import { StandbyOwner, type StandbyScreen } from "./standby_owner.js";
import { standbyRevision } from "./standby_request.js";

const StandbyContext = createContext<StandbyOwner | undefined>(undefined);

/** Give one standby owner to a shell, and keep it told of the route. */
export function StandbyProvider({
  catalogue,
  children,
  route,
}: {
  catalogue: Catalogue;
  children: ReactNode;
  route: ShellRoute;
}) {
  const [owner] = useState(() => new StandbyOwner());
  const registry = useOptionalShellFrameRegistry();
  useLayoutEffect(() => owner.bind(registry), [owner, registry]);
  const shown =
    route.view.kind === "target" ? route.view.target.entry.path : undefined;
  useLayoutEffect(() => owner.show(shown), [owner, shown]);
  useLayoutEffect(
    () => owner.revise(standbyRevision(catalogue)),
    [catalogue, owner],
  );
  useEffect(() => () => owner.end(), [owner]);
  return <StandbyContext value={owner}>{children}</StandbyContext>;
}

/** The standby owner of the shell, if one holds the caller. */
export function useStandbyOwner(): StandbyOwner | undefined {
  return useContext(StandbyContext);
}

function subscribeToNothing(): () => void {
  return () => undefined;
}

function nothing(): undefined {
  return undefined;
}

/** The screen that waits, which each change renders again. */
export function useStandbyScreen(): StandbyScreen | undefined {
  const owner = useStandbyOwner();
  return useSyncExternalStore(
    owner?.subscribe ?? subscribeToNothing,
    owner?.snapshot ?? nothing,
    nothing,
  );
}

/**
 * Tell the owner which frames the canvas shows, as one key that names the
 * shown schemes and viewports, the frame that the compact layout picks, and
 * whether a comparison covers the frames.
 */
export function useStandbyFrames(key: string): void {
  const owner = useStandbyOwner();
  useLayoutEffect(() => owner?.frames(key), [key, owner]);
}
