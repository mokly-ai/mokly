import { AsyncLocalStorage } from "node:async_hooks";

import type { ReactNode } from "react";

import type { StyleCapture } from "../authoring/runtime.js";
import type { CollectedStyle } from "../generated/sidecar/CollectedStyle.js";

import type { Generation } from "./bundle.js";
import { emotionOwners } from "./emotion-ownership.js";
import type { EmotionCache } from "./emotion-ownership.js";
import { HtmlInput } from "./html_input.js";
import { registryIndexOf } from "./registry-index.js";
import { nextFontStyles } from "./registry-styles.js";
import type { RenderScope } from "./render-session.js";
import type { InlineAttribution } from "./style-ownership.js";
import { styledOwners } from "./styled-ownership.js";
import type { StyledAdapter } from "./styled-ownership.js";

/**
 * Delivery uses the original sheet bytes. Comparison uses separate rule owners.
 * The registry index of the generation filters the persistent registry.
 */
export function collectStyles(
  generation: Pick<Generation, "require" | "registrations">,
  { runtime, folder }: RenderScope,
  render: (node: ReactNode) => string,
  node: ReactNode,
  entryOwner?: string,
): {
  input: HtmlInput;
  styles: CollectedStyle[];
  inlineAttribution: InlineAttribution;
} {
  const styles: CollectedStyle[] = [];
  const React = runtime.react;
  const bodyOwners = new AsyncLocalStorage<{ owner: string | undefined }>();
  const currentOwner = (fallback: string | undefined) => {
    const scope = bodyOwners.getStore();
    return scope ? scope.owner : fallback;
  };
  const optional = (name: string) => {
    try {
      return generation.require(name);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "MODULE_NOT_FOUND"
      )
        return undefined;
      throw error;
    }
  };
  const adapters = generation.registrations.styleAdapters(folder);
  const styled = adapters.styled as StyledAdapter | undefined;
  const sheet = styled ? new styled.ServerStyleSheet() : undefined;
  const styledCapture = sheet
    ? styledOwners(sheet.instance, entryOwner, currentOwner)
    : undefined;
  const native = adapters.native as ReturnType<NodeJS.Require>;
  if (native)
    native.AppRegistry.registerComponent(
      "__mokly_sidecar_styles__",
      () => () => null,
    );
  const nativeSheet = () =>
    native?.AppRegistry.getApplication(
      "__mokly_sidecar_styles__",
    ).getStyleElement().props.dangerouslySetInnerHTML.__html ?? "";
  try {
    if (sheet) node = sheet.collectStyles(node);
    const emotion = adapters.emotion as
      | {
          CacheProvider: React.ElementType;
          __unsafe_useEmotionCache(): EmotionCache | null;
        }
      | undefined;
    const createCache = optional("@emotion/cache");
    const createServer = optional("@emotion/server/create-instance");
    let emotionCapture: ReturnType<typeof emotionOwners> | undefined;
    let emotionServer:
      | { extractCritical(html: string): { css: string; ids: string[] } }
      | undefined;
    if (emotion && createCache && createServer) {
      const cache: EmotionCache = (createCache.default ?? createCache)({
        key: "mokly",
      });
      // Server extraction enables compat mode before rendering, as in ordinary SSR.
      emotionServer = (createServer.default ?? createServer)(cache);
      emotionCapture = emotionOwners(cache, currentOwner);
      node = React.createElement(
        emotion.CacheProvider,
        { value: emotionCapture.forOwner(entryOwner) },
        node,
      );
    }
    function Scope({
      owner,
      children,
    }: {
      owner: string | undefined;
      children: ReactNode;
    }) {
      let output = children;
      if (styled && styledCapture) {
        const context = React.useContext(styled.StyleSheetContext);
        output = React.createElement(
          styled.StyleSheetContext.Provider,
          {
            value: {
              ...context,
              styleSheet: styledCapture.forOwner(owner, context.styleSheet),
            },
          },
          output,
        );
      }
      if (emotion && emotionCapture) {
        const cache = emotion.__unsafe_useEmotionCache();
        output = React.createElement(
          emotion.CacheProvider,
          {
            value: emotionCapture.forOwner(owner, cache),
          },
          output,
        );
      }
      return output;
    }
    const capture: StyleCapture = {
      entryOwner,
      run: (owner, body) => bodyOwners.run({ owner }, body),
      wrap: (owner, children) =>
        React.createElement(Scope, { owner, children }),
    };
    node = React.createElement(
      runtime.contexts.styles.Provider,
      { value: capture },
      node,
    );
    const input = new HtmlInput(render(node));
    if (emotionServer && emotionCapture) {
      const extracted = emotionServer.extractCritical(input.html);
      if (extracted.css)
        styles.push({
          css: extracted.css,
          owners: [],
          attribution: emotionCapture.records(extracted.ids),
        });
    }
    if (sheet) {
      for (const element of sheet.getStyleElement()) {
        const css = element.props.dangerouslySetInnerHTML?.__html;
        if (css)
          styles.push({
            css,
            owners: [],
            attribution: styledCapture!.records(),
          });
      }
    }
    const registry = registryIndexOf(folder ? adapters : generation).styles(
      nativeSheet(),
      input,
    );
    if (registry) styles.push({ css: registry, owners: [] });
    const fonts = nextFontStyles(adapters, input);
    if (fonts) styles.push({ css: fonts, owners: [] });
    const emotionInline = emotionCapture?.inlineAttribution();
    const styledInline = styledCapture?.inlineAttribution();
    return {
      input,
      styles,
      inlineAttribution(css, attributes) {
        const emotionToken = attributes.find(
          (attribute) => attribute.name === "data-emotion",
        )?.value;
        if (emotionToken) return emotionInline?.(emotionToken, css);
        if (attributes.some((attribute) => attribute.name === "data-styled"))
          return styledInline?.(css);
        return undefined;
      },
    };
  } finally {
    sheet?.seal();
  }
}
