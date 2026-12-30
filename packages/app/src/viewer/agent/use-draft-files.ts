import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { uploadAgentAttachment } from "../../data/agent-attachments";
import type { Write } from "../../settings/write";

import { draftFile, fileFacts } from "./draft-files";
import type { DraftFile, DraftFileState, UploadedFile } from "./draft-files";
import { isExpiredUpload, isOldUpload, uploadStart } from "./upload-age";

/**
 * Sends a message with the IDs of its files, in their order, and answers
 * whether the send began. `later` says that old files uploaded again first,
 * so the reader's press is over.
 */
export type SendFiles = (ids: readonly string[], later: boolean) => boolean;

/** The files of one composer's message, and what its controls do to them. */
export interface ComposerFiles {
  files: readonly DraftFile[];
  /** Whether a file holds the send: one that uploads, failed or is too large. */
  held: boolean;
  /** Whether a send waits here, for new uploads of its old files. */
  renewing: boolean;
  /**
   * Send with the files: at once, or after each file whose upload is old
   * uploaded again and `go` could begin. A new upload that fails, a removal
   * of any of the files and the end of the place each stop a send that waits.
   */
  send: (go: SendFiles) => void;
  /** Stop a send that waits here. Its files upload on. */
  stop: () => void;
  add: (files: readonly File[]) => void;
  remove: (key: string) => void;
  /** Upload a file again after its upload failed. */
  retry: (key: string) => void;
  /** These files went with their message, so they leave the composer. */
  sent: () => void;
}

/**
 * The send's write as its composer shows it: it also works while a send waits
 * for the old files of the message.
 */
export function writeWith(write: Write, files: ComposerFiles): Write {
  return files.renewing ? { ...write, pending: true, working: true } : write;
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

/** The files after a send found some of them too old. */
function renewed(
  files: readonly DraftFile[],
  old: readonly string[],
): readonly DraftFile[] {
  return files.map((file) =>
    file.state.kind === "ready" && old.includes(file.key)
      ? { ...file, state: { kind: "uploading", done: 0, earlier: file.state } }
      : file,
  );
}

/** The state of a file whose upload failed: its earlier upload, while it lasts. */
function afterFailure(earlier: UploadedFile | undefined): DraftFileState {
  return earlier && !isExpiredUpload(earlier.started)
    ? earlier
    : { kind: "failed" };
}

function idsOf(files: readonly DraftFile[]): string[] {
  return files.flatMap(({ state }) =>
    state.kind === "ready" ? [state.attachmentId] : [],
  );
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
  // The places whose send waits, each with the files of its message, and
  // what each send does then.
  const [renewing, setRenewing] = useState<
    Readonly<Record<string, readonly string[]>>
  >({});
  const sends = useRef(new Map<string, SendFiles>());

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
        .flatMap(({ key, source, state }) =>
          state.kind === "uploading"
            ? [[key, { source, earlier: state.earlier }] as const]
            : [],
        ),
    );
    for (const [key, stop] of running) {
      if (waiting.has(key)) continue;
      stop.abort();
      running.delete(key);
    }
    for (const [key, { source, earlier }] of waiting) {
      if (running.has(key)) continue;
      const stop = new AbortController();
      running.set(key, stop);
      // An upload that ended stays in `running` until its file's new state
      // renders, so an effect between the two starts it no second time.
      const settle = (state: DraftFileState) => {
        if (running.get(key) === stop)
          setPlaces((current) =>
            changed(current, key, (held) => ({ ...held, state })),
          );
      };
      // The API counts from the arrival, which is later, so the start is safe.
      const started = uploadStart();
      uploadAgentAttachment(projectId, source, stop.signal, (done) =>
        settle({ kind: "uploading", done, ...(earlier && { earlier }) }),
      ).then(
        (attachmentId) => settle({ kind: "ready", attachmentId, started }),
        () => settle(afterFailure(earlier)),
      );
    }
  }, [places, projectId]);

  const stopSend = useCallback((place: string) => {
    sends.current.delete(place);
    setRenewing(({ [place]: _, ...others }) => others);
  }, []);
  // This runs after every render, because the end of another send, for which
  // `go` could not begin, changes nothing here.
  useEffect(() => {
    for (const [place, keys] of Object.entries(renewing)) {
      const files = place.startsWith(scope + "\n") ? (places[place] ?? []) : [];
      const go = sends.current.get(place);
      const whole =
        files.map((file) => file.key).join() === keys.join() &&
        files.every((file) => file.state.kind !== "failed");
      const uploads = files.some((file) => file.state.kind === "uploading");
      if (go && whole && (uploads || !go(idsOf(files), true))) continue;
      stopSend(place);
    }
  });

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
        renewing: place in renewing,
        send: (go) => {
          const old = files.flatMap(({ key, state }) =>
            state.kind === "ready" && isOldUpload(state.started) ? [key] : [],
          );
          if (old.length === 0) {
            go(idsOf(files), false);
            return;
          }
          sends.current.set(place, go);
          setRenewing((current) => ({
            ...current,
            [place]: files.map((file) => file.key),
          }));
          setPlaces((current) => ({
            ...current,
            [place]: renewed(current[place] ?? [], old),
          }));
        },
        stop: () => stopSend(place),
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
    [places, renewing, scope, stopSend, add, drop],
  );
}
