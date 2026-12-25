import type { TestContext } from "node:test";

/*
 * An `XMLHttpRequest` that sends nothing: each upload waits until the test
 * says how far it is and how it ends.
 */

/** One upload that the app started, in the hands of the test. */
export interface HeldUpload {
  method: string;
  path: string;
  headers: Readonly<Record<string, string>>;
  body: Blob;
  aborted: boolean;
  progress: (loaded: number, total: number) => void;
  answer: (status: number, body: unknown) => void;
  /** Mokly takes the file, as the attachment of this ID. */
  accept: (attachmentId: string) => void;
}

/** Hold every upload of the test. Return them in the order that they start. */
export function heldUploads(t: TestContext): HeldUpload[] {
  const uploads: HeldUpload[] = [];
  class HeldRequest {
    withCredentials = false;
    status = 0;
    responseText = "";
    upload: { onprogress?: (event: object) => void } = {};
    onload?: () => void;
    onabort?: () => void;
    onloadend?: () => void;
    private target = { method: "", path: "" };
    private headers: Record<string, string> = {};
    private held: HeldUpload | undefined;
    open(method: string, url: string | URL) {
      this.target = { method, path: new URL(url).pathname };
    }
    setRequestHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
    }
    getResponseHeader() {
      return null;
    }
    send(body: Blob) {
      const answer = (status: number, answered: unknown) => {
        this.status = status;
        this.responseText = JSON.stringify(answered);
        this.onload?.();
        this.onloadend?.();
      };
      this.held = {
        ...this.target,
        headers: this.headers,
        body,
        aborted: false,
        progress: (loaded, total) =>
          this.upload.onprogress?.({ loaded, total }),
        answer,
        accept: (attachmentId) => answer(201, { attachmentId }),
      };
      uploads.push(this.held);
    }
    abort() {
      if (this.held) this.held.aborted = true;
      this.onabort?.();
      this.onloadend?.();
    }
  }
  const before = globalThis.XMLHttpRequest;
  Object.assign(globalThis, { XMLHttpRequest: HeldRequest });
  t.after(() => {
    Object.assign(globalThis, { XMLHttpRequest: before });
  });
  return uploads;
}
