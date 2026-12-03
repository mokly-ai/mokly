import { fileDigest } from "./file-digests.js";
import { regularFile } from "./storybook-folders.js";

export type MainCandidate =
  | { kind: "readable"; digest: string }
  | { kind: "absent" }
  | { kind: "unreadable"; error: unknown };

async function digestCandidate(file: string): Promise<string | null> {
  return (await regularFile(file)) ? fileDigest(file) : null;
}

/** Read a candidate without treating a failed read as an absent file. */
export async function readMainCandidate(
  file: string,
  digest: (
    file: string,
  ) => string | null | Promise<string | null> = digestCandidate,
): Promise<MainCandidate> {
  try {
    const value = await digest(file);
    return value === null
      ? { kind: "absent" }
      : { kind: "readable", digest: value };
  } catch (error) {
    return { kind: "unreadable", error };
  }
}
