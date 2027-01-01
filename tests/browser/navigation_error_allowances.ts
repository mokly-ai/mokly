import type { ErrorAllowance } from "./error_monitor.js";

const exact = (text: string) =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n?$`, "u");

/** This fixture deliberately embeds a script-denied document outside /static/. */
export const nestedScriptNotice: ErrorAllowance = {
  kind: "console",
  message: exact(
    "Blocked script execution in 'https://cross-origin.example.test/nested.html' because the document's frame is sandboxed and the 'allow-scripts' permission is not set.",
  ),
  url: /^(?:https:\/\/cross-origin\.example\.test\/nested\.html)?$/u,
};

/**
 * A live frame runs scripts, so the nested cross-origin document's script runs
 * too, and the browser denies its write to the live frame's window.
 */
export const nestedLiveScriptDenial: ErrorAllowance = {
  kind: "pageerror",
  message: exact(
    `Failed to set a named property '__crossScriptRan' on 'Window': Blocked a frame with origin "https://cross-origin.example.test" from accessing a cross-origin frame.`,
  ),
};

/**
 * A Props edit's render of the home screen holds no other document, so the
 * generated details document that the render's nested frame names is not
 * found under the render's address.
 */
export const renderedNestedDocument: ErrorAllowance = {
  kind: "console",
  message:
    /^Failed to load resource: the server responded with a status of 404 \(Not Found\)$/u,
  url: /\/mokly-viewer\/components\/renders\/[^/]+\/static\/mokly-generated\/fixture\/nested\/details\/index\.(?:desktop|mobile)\.html$/u,
};

/**
 * Each denied operation is exercised explicitly by the sandbox security test.
 * `live` names the origin of the live frame, whose document carries the
 * `mokly-host` query, when the test presses in a live frame.
 */
export function navigationDenials(
  allow: (rule: ErrorAllowance) => void,
  origin: string,
  live?: string,
): void {
  const home = `${origin}/view/fixture/nested/home/`;
  const frameOrigin = live ?? origin;
  const query = live ? `?mokly-host=${encodeURIComponent(origin)}` : "";
  const document = `${frameOrigin}/static/mokly-generated/fixture/nested/home/index.mobile.html${query}`;
  const nested = `${frameOrigin}/static/fixture/nested/home/nested.html`;
  const cross = "https://cross-origin.example.test/nested.html";
  const suffix =
    "The frame attempting navigation of the top-level window is sandboxed, but the flag of 'allow-top-navigation' or 'allow-top-navigation-by-user-activation' is not set.";
  const messages = [
    ...[document, nested, "about:srcdoc"].map(
      (source) =>
        `Unsafe attempt to initiate navigation for frame with URL '${home}' from frame with URL '${source}'. ${suffix}`,
    ),
    `Unsafe attempt to initiate navigation for frame with origin '${origin}' from frame with URL '${cross}'. ${suffix}`,
    "Blocked form submission to '#home' because the form's frame is sandboxed and the 'allow-forms' permission is not set.",
    ...[document, cross].map(
      (source) =>
        `Blocked opening '${source}#popup' in a new window because the request was made in a sandboxed frame whose 'allow-popups' permission is not set.`,
    ),
  ];
  for (const message of messages)
    allow({ kind: "console", message: exact(message) });
}
