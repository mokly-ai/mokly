import { useCallback, useEffect, useRef, useState } from "react";

import type { EntryReads, ViewerAddress, ViewerEntry } from "./entry";

type PublicationEntry = Extract<ViewerEntry, { kind: "publication" }>;

/** The publication a short address shows, and the reference it shows it for. */
interface Held {
  identity: string;
  entry: PublicationEntry;
}

/**
 * The reference that a short address names: the project with its branch, its
 * pull request or the standalone entry. A publication address and a build
 * address name a fixed record, so they name no reference to hold for. The
 * plan and the agent discovery answer are not part of it, because a change of
 * either resolves the same reference again.
 */
export function referenceIdentity(address: ViewerAddress): string | undefined {
  if (address.buildId !== undefined || address.publicationId !== undefined) {
    return undefined;
  }
  const { ref } = address;
  const named =
    ref === undefined
      ? "standalone"
      : ref.kind === "branch"
        ? "branch:" + ref.name
        : "pull:" + ref.number;
  return address.projectId + "|" + named;
}

/**
 * Keep the publication that a short address shows while its reference
 * resolves again in the same page. The first ready publication that the
 * reference resolves to is held, and every later answer for the same
 * reference shows it instead, so a reload or a new plan never moves the
 * reader. An agent branch's answer is always shown, because its stage has
 * rules of its own. Another reference shows its own answer and holds its own
 * first ready publication. A move to another reference drops the hold, so a
 * reader who comes back resolves the reference again.
 *
 * `show` reads one publication and holds it for the reference that was shown
 * at the press, when that reference is still shown at the answer. A failed
 * read keeps the held publication.
 */
export function useHeldPublication(
  first: ViewerEntry,
  identity: string | undefined,
  projectId: string,
  reads: Pick<EntryReads, "getPublication">,
): { entry: ViewerEntry; show?: (publicationId: string) => void } {
  const [held, setHeld] = useState<Held>();
  const current =
    identity !== undefined && held?.identity === identity ? held : undefined;
  const adopt =
    identity !== undefined &&
    current === undefined &&
    first.kind === "publication" &&
    first.publication.state === "ready"
      ? first
      : undefined;

  useEffect(() => {
    setHeld((last) => (last?.identity === identity ? last : undefined));
  }, [identity]);

  useEffect(() => {
    if (identity !== undefined && adopt) setHeld({ identity, entry: adopt });
  }, [identity, adopt]);

  const shown = useRef(identity);
  const presses = useRef(0);
  useEffect(() => {
    shown.current = identity;
  });

  const show = useCallback(
    (publicationId: string) => {
      if (identity === undefined) return;
      const press = ++presses.current;
      reads.getPublication(projectId, publicationId).then(
        (publication) => {
          if (press !== presses.current || shown.current !== identity) return;
          setHeld({ identity, entry: { kind: "publication", publication } });
        },
        () => undefined,
      );
    },
    [identity, projectId, reads],
  );

  const entry =
    current === undefined || first.kind === "agent-branch"
      ? first
      : current.entry;
  return { entry, show: identity === undefined ? undefined : show };
}
