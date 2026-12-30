/**
 * How long ago an upload started. The API deletes an upload that no message
 * names 24 hours after it arrived, so `agent-sessions-attachments.md` has a
 * send upload an older file again.
 */

const hour = 60 * 60 * 1_000;
/** Leaves a send with its other uploads an hour before the API's limit. */
const oldAfter = 23 * hour;
const expiresAfter = 24 * hour;

/** When an upload started, on the computer's clock and on the page's own. */
export interface UploadStart {
  computer: number;
  page: number;
}

export function uploadStart(): UploadStart {
  return { computer: Date.now(), page: performance.now() };
}

/**
 * The longer of what the two clocks say: a change can set the computer's
 * clock back, and the page's can stand still while the computer sleeps.
 */
function age({ computer, page }: UploadStart): number {
  return Math.max(Date.now() - computer, performance.now() - page);
}

/**
 * Whether a send uploads the file again. An upload from later than now has an
 * unknown age, because the computer's clock went back.
 */
export function isOldUpload(start: UploadStart): boolean {
  return Date.now() < start.computer || age(start) >= oldAfter;
}

/** Whether the API no longer takes the upload in a message. */
export function isExpiredUpload(start: UploadStart): boolean {
  return age(start) >= expiresAfter;
}
