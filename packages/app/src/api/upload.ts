import { isDesktopShell } from "../navigation/desktop-shell";

import { correlationHeader, mutationHeaders, requestId } from "./client";
import { desktopAccessToken } from "./desktop-auth";
import { decodeApiError, transportError } from "./errors";

/**
 * One request whose body is the raw bytes of a file. The typed client sends
 * every other request, but `fetch` reports no progress of a body, so this one
 * uses `XMLHttpRequest`, with the same session, headers and failures.
 */

/** What one upload sends, and who hears of it. */
export interface Upload {
  url: URL;
  body: Blob;
  headers: Readonly<Record<string, string>>;
  /** Ends the upload, whose promise then rejects. */
  signal: AbortSignal;
  /** Hears the share of the body that has gone, from 0 to 1. */
  onProgress: (done: number) => void;
}

/** The browser session's CSRF token, or the desktop app's bearer. */
async function credentialHeaders(): Promise<Record<string, string>> {
  if (!isDesktopShell())
    return { "X-CSRF-Token": mutationHeaders()["X-CSRF-Token"] };
  const token = await desktopAccessToken();
  return token ? { Authorization: "Bearer " + token } : {};
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Upload one body. Answer with the parsed JSON, or throw the typed failure. */
export async function uploadBytes(upload: Upload): Promise<unknown> {
  const { signal, onProgress } = upload;
  const correlation = requestId();
  const headers = {
    ...upload.headers,
    ...(await credentialHeaders()),
    ...correlationHeader(correlation),
    "Content-Type": "application/octet-stream",
  };
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const lost = () => reject(transportError(correlation));
    const stop = () => request.abort();
    request.open("POST", upload.url);
    request.withCredentials = !isDesktopShell();
    for (const [name, value] of Object.entries(headers))
      request.setRequestHeader(name, value);
    request.upload.onprogress = ({ loaded, total }) =>
      onProgress(total > 0 ? loaded / total : 0);
    request.onerror = lost;
    request.onabort = lost;
    request.ontimeout = lost;
    request.onloadend = () => signal.removeEventListener("abort", stop);
    request.onload = () => {
      const body = parsed(request.responseText);
      if (request.status >= 200 && request.status < 300) {
        resolve(body);
        return;
      }
      const answered = new Headers();
      for (const name of ["x-request-id", "retry-after"]) {
        const value = request.getResponseHeader(name);
        if (value !== null) answered.set(name, value);
      }
      const { status } = request;
      reject(
        decodeApiError(
          body,
          new Response(null, { status, headers: answered }),
          correlation,
        ),
      );
    };
    if (signal.aborted) {
      lost();
      return;
    }
    signal.addEventListener("abort", stop);
    request.send(upload.body);
  });
}
