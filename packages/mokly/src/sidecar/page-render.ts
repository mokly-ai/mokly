import { failOnAuthoringErrors } from "../authoring/errors.js";
import { definitionData } from "../authoring/runtime.js";
import type { PageResult } from "../generated/sidecar/PageResult.js";

import type { Generation } from "./bundle.js";
import { SidecarError, detail, handleLocation } from "./errors.js";
import { HtmlInput } from "./html_input.js";
import { finishMarkup } from "./markup.js";
import { renderScope, renderSession } from "./render-session.js";

/** Render a page definition to its complete document. */
export function renderPage(generation: Generation, handle: string): PageResult {
  const location = handleLocation(handle);
  const { input } = definitionData(generation.handles.get(handle))!;
  try {
    const scope = renderScope(generation, handle);
    const session = renderSession(
      generation,
      { viewport: "desktop", colorScheme: "light" },
      location,
      scope,
    );
    const html = scope.runtime.withSession(session, () =>
      failOnAuthoringErrors(() => pageDocument(input as { render(): unknown })),
    );
    return {
      html: finishMarkup(new HtmlInput(html), session, false).html,
      resources: [],
    };
  } catch (error) {
    throw new SidecarError("render-failed", `${location}: ${detail(error)}`);
  }
}

/** The text that a page's callback returns. A promise is no text. */
function pageDocument(page: { render(): unknown }): string {
  const html = page.render();
  if (typeof html === "string") return html;
  if (html && typeof html === "object" && "then" in html)
    Promise.resolve(html).catch(() => {});
  throw new Error("page render must synchronously return a string");
}
