import type { ComposerFiles } from "../../../viewer/agent/use-draft-files";

/** A composer whose message has no files. */
export const noFiles: ComposerFiles = {
  files: [],
  held: false,
  renewing: false,
  send: (go) => void go([], false),
  stop: () => undefined,
  add: () => undefined,
  remove: () => undefined,
  retry: () => undefined,
  sent: () => undefined,
};
