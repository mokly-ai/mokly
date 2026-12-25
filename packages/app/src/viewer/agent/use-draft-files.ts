import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { uploadAgentAttachment } from "../../data/agent-attachments";

import { draftFile, fileFacts } from "./draft-files";
import type { DraftFile } from "./draft-files";

/** The files of one composer's message, and what its controls do to them. */
export interface ComposerFiles {
  files: readonly DraftFile[];
  /** Whether a file holds the send: one that uploads, failed or is too large. */
  held: boolean;
  /** The IDs that a send gives, in the order of the files. */
  ids: readonly string[];
  add: (files: readonly File[]) => void;
  remove: (key: string) => void;
  /** Upload a file again after its upload failed. */
  retry: (key: string) => void;
  /** These files went with their message, so they leave the composer. */
  sent: () => void;
}

type Places = Readonly<Record<string, readonly DraftFile[]>>;

/** The files with one of them changed, or the same files when it is gone. */
function changed(
  places: Places,
  key: string,
  next: (file: DraftFile) => DraftFile,
): Places {
  const place = Object.keys(places).find((name) =>
    places[name]?.some((file) => file.key === key),
  );
  if (place === undefined) return places;
  return {
    ...places,
    [place]: (places[place] ?? []).map((file) =>
      file.key === key ? next(file) : file,
    ),
  };
}

/**
 * The files that the reader attached in each place of a composer, such as
 * each session's tab. A file uploads while its state says so, so a removal,
 * another `scope` and the end of the composer each stop its upload. `kept`
 * are the files that the first place starts with, `""`: the ones that had not
 * uploaded yet upload again.
 */
export function useDraftFiles(
  projectId: string,
  scope: string,
  kept: readonly DraftFile[] = [],
): (place: string) => ComposerFiles {
  const [places, setPlaces] = useState<Places>(() => ({
    [scope + "\n"]: kept,
  }));
  const uploads = useRef(new Map<string, AbortController>());

  useEffect(
    () =>
      setPlaces((current) => {
        const own = Object.entries(current).filter(([place]) =>
          place.startsWith(scope + "\n"),
        );
        return own.length === Object.keys(current).length
          ? current
          : Object.fromEntries(own);
      }),
    [scope],
  );

  useEffect(() => {
    const running = uploads.current;
    const waiting = new Map(
      Object.values(places)
        .flat()
        .filter((file) => file.state.kind === "uploading")
        .map((file) => [file.key, file]),
    );
    for (const [key, stop] of running) {
      if (waiting.has(key)) continue;
      stop.abort();
      running.delete(key);
    }
    for (const [key, file] of waiting) {
      if (running.has(key)) continue;
      const stop = new AbortController();
      running.set(key, stop);
      // An upload that ended stays in `running` until its file's new state
      // renders, so an effect between the two starts it no second time.
      const settle = (state: DraftFile["state"]) => {
        if (running.get(key) === stop)
          setPlaces((current) =>
            changed(current, key, (held) => ({ ...held, state })),
          );
      };
      uploadAgentAttachment(projectId, file.source, stop.signal, (done) =>
        settle({ kind: "uploading", done }),
      ).then(
        (attachmentId) => settle({ kind: "ready", attachmentId }),
        () => settle({ kind: "failed" }),
      );
    }
  }, [places, projectId]);

  useEffect(() => {
    const running = uploads.current;
    return () => {
      for (const stop of running.values()) stop.abort();
      running.clear();
    };
  }, []);

  const add = useCallback((place: string, sources: readonly File[]) => {
    if (sources.length === 0) return;
    const added = sources.map(draftFile);
    setPlaces((current) => ({
      ...current,
      [place]: [...(current[place] ?? []), ...added],
    }));
    for (const { key, source } of added)
      void fileFacts(source).then((facts) =>
        setPlaces((current) =>
          changed(current, key, (file) => ({ ...file, ...facts })),
        ),
      );
  }, []);
  const drop = useCallback(
    (place: string, keys: readonly string[]) =>
      setPlaces((current) => ({
        ...current,
        [place]: (current[place] ?? []).filter(
          (file) => !keys.includes(file.key),
        ),
      })),
    [],
  );

  return useMemo(
    () => (name) => {
      const place = scope + "\n" + name;
      const files = places[place] ?? [];
      return {
        files,
        held: files.some((file) => file.state.kind !== "ready"),
        ids: files.flatMap(({ state }) =>
          state.kind === "ready" ? [state.attachmentId] : [],
        ),
        add: (sources) => add(place, sources),
        remove: (key) => drop(place, [key]),
        retry: (key) =>
          setPlaces((current) =>
            changed(current, key, (file) => ({
              ...file,
              state: { kind: "uploading", done: 0 },
            })),
          ),
        sent: () =>
          drop(
            place,
            files.map((file) => file.key),
          ),
      };
    },
    [places, scope, add, drop],
  );
}
