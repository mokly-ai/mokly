import { SharedUiThemeProvider } from "@firna/ui/theme";
import { staticUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { tokenCss } from "@mokly-cloud/tokens/token-css";
import type { ReactNode } from "react";

import "../../../mockups/styles/product/viewer-bar.css";
import "../../../mockups/styles/product/viewer-controls.css";
import "../../../mockups/styles/product/viewer-new-branch.css";
import "../../../mockups/styles/product/viewer-canvas-presence.css";
import type { Viewport } from "@mokly/mokly";

import type { PresencePerson } from "../../../mockups/src/fixtures/presence.js";
import { sample } from "../../../mockups/src/fixtures/product.js";
import { publication } from "../../../mockups/src/fixtures/publications.js";
import { MockupRenderContext } from "../../../mockups/src/render-context.js";
import { defaultReader } from "../../../mockups/src/screens/product/viewer/account-trigger.js";
import {
  PublishedSlotCenter,
  PublishedSlotEnd,
  PublishedSlotStart,
  type PublishedSubject,
} from "../../../mockups/src/screens/product/viewer/published-slots.js";
import type { TopBarProps } from "../library/chrome/top-bar.js";

import { useRenderedAppearance } from "./appearance.js";

/**
 * The ready branch that every shell design shows, the subject of the
 * cloud's Branch drawings.
 */
const subject: PublishedSubject = {
  label: publication.branch,
  meta: { sha: publication.sha },
  kind: "branch",
};

/** The others who have the project open, as the design's top bar names them. */
type BarPeople = TopBarProps["people"];

/**
 * A person of the design as the cloud's bar draws them: their initials from
 * the first letters of their first two words, on Welcome, the screen that
 * every Presence design opens.
 */
function presencePerson({
  key,
  name,
  color,
}: NonNullable<BarPeople>[number]): PresencePerson {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
  return { key, name, initials, color, screen: "Welcome" };
}

/** The cloud's controls in the three host slots of the package top bar. */
export interface CloudBarSlots {
  start: ReactNode;
  center: ReactNode;
  end: ReactNode;
}

/**
 * The cloud's controls in the package top bar, as a reader of a published
 * branch sees them: the workspace and project switcher in the start slot,
 * the publication pill with New branch's + joined to it in the centre slot,
 * and Comments, History, Share and the reader's avatar in the end slot. The
 * compact bar keeps the pill with its + and Comments, and holds the rest under
 * More. `people` adds the others who have the project open before Comments. Each
 * control is the part that the cloud's own drawings render, from
 * `docs/mockups`, so both draw one bar.
 */
export function cloudBarSlots({
  people,
  viewport,
}: {
  people?: BarPeople;
  viewport: Viewport;
}): CloudBarSlots {
  const presence =
    people === undefined || people.length === 0
      ? undefined
      : { people: people.map(presencePerson) };
  return {
    start: (
      <PublishedSlotStart
        viewport={viewport}
        workspace={sample.workspace}
        project={sample.project}
      />
    ),
    center: (
      <PublishedSlotCenter
        viewport={viewport}
        subject={subject}
        newBranch
        {...(presence === undefined ? {} : { presence })}
      />
    ),
    end: (
      <PublishedSlotEnd
        viewport={viewport}
        account={defaultReader}
        layered={false}
        comments={false}
        {...(presence === undefined ? {} : { presence })}
      />
    ),
  };
}

/**
 * The cloud document's context around a top bar that holds the cloud's
 * controls: the cloud tokens and the shared UI theme in the rendered
 * appearance, and the render context that the cloud's parts read.
 */
export function CloudBarScope({
  children,
  viewport,
}: {
  children: ReactNode;
  viewport: Viewport;
}) {
  const colorScheme = useRenderedAppearance();
  return (
    <MockupRenderContext.Provider
      value={{ colorScheme, viewport, path: "app/viewer" }}
    >
      <style>{tokenCss(colorScheme, viewport)}</style>
      <SharedUiThemeProvider theme={staticUiTheme(colorScheme, "default")}>
        {children}
      </SharedUiThemeProvider>
    </MockupRenderContext.Provider>
  );
}
