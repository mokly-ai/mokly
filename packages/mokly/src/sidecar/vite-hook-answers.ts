import type { ResolveHookContext } from "node:module";

/** Record the module `url` that a hook of the project gives for a request. */
type RecordAnswer = (
  specifier: string,
  context: ResolveHookContext,
  url: string,
) => void;

let record: RecordAnswer | undefined;

/** Let `next` record each answer for which the hook of Mokly did not run. */
export function recordAnswers(next: RecordAnswer): void {
  record = next;
}

export const recordAnswer: RecordAnswer = (...answer) => record?.(...answer);
