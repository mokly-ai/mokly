import { registerHooks } from "node:module";
import type { TestContext } from "node:test";

import { currentDocumentPath } from "@mokly/model";

import type { WireVersion } from "../dist/probe/schema.js";

import { probeDocument, probeWire } from "./probe_element_wire_fixture.js";

const PROBE_PAGE = `/${currentDocumentPath("welcome/index.html")}`;
const LIVE_FILE = "mokly.live/fixture.mjs";
const RUNTIME_URL = `https://frames.test/${currentDocumentPath(LIVE_FILE)}`;

export const liveStart = { type: "live-start", requestId: 1 } as const;
export const validMap = {
  version: 1,
  module: `../${LIVE_FILE}`,
  data: { title: "Live layout" },
};

export function putLiveMap(doc: Document, value: unknown = validMap) {
  const map = doc.createElement("template");
  map.setAttribute("data-mokly-live-map", "");
  map.content.textContent = JSON.stringify(value);
  doc.head.prepend(map);
  return map;
}

export function liveProbe(
  t: TestContext,
  source?: string,
  version: WireVersion = 11,
) {
  const { doc, win } = probeDocument(t, PROBE_PAGE);
  const requested: string[] = [];
  const moduleUrl =
    source === undefined
      ? undefined
      : `data:text/javascript,${encodeURIComponent(source)}`;
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (!specifier.startsWith("https:")) return next(specifier, context);
      requested.push(specifier);
      if (specifier !== RUNTIME_URL || !moduleUrl)
        throw new Error("No test module");
      return { url: moduleUrl, shortCircuit: true };
    },
  });
  t.after(() => hook.deregister());
  let reportOutcome: (data: unknown) => void;
  const outcome = new Promise<unknown>((resolve) => {
    reportOutcome = resolve;
  });
  const wire = probeWire(t, win, version, {
    loadModule: true,
    onReport(body) {
      if (
        body &&
        typeof body === "object" &&
        "type" in body &&
        body.type === "live-state"
      )
        reportOutcome(body);
    },
  });
  return {
    ...wire,
    doc,
    win,
    requested,
    outcome,
    load: () => import(moduleUrl!),
  };
}
