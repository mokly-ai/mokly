import type { Viewport } from "@mokly/mokly";

import { builds } from "../../../fixtures/builds";
import { addresses, sample } from "../../../fixtures/product";
import type { ScreenState } from "../../../fixtures/product-states";
import {
  billing,
  failureReference,
  projectConfig,
  stateScreenPath,
} from "../../../fixtures/product-states";
import type { Visibility } from "../../../fixtures/project-visibility";
import { site } from "../../../fixtures/site";
import { Action, Facts, SiteLink, StateMessage } from "../page-parts";
import { factPlaceholder } from "../placeholders";

import { AccountShell } from "./account-shell";

/** The default branch the project's first build publishes. */
const defaultBranch = builds.setup.reference.name;

/**
 * Where Open project leads: to the viewer with the first build, or to the
 * project's empty viewer.
 */
const openProject = {
  default: "product/viewer/standalone/publish/publishing",
  empty: "product/viewer/standalone/empty",
} as const;

/**
 * The facts established in setup, or their waiting form. The source form
 * determines the config path, and the reader chooses the visibility.
 */
function ProjectFacts({
  waits,
  builds,
  visibility,
}: {
  waits: boolean;
  builds: boolean;
  visibility: Visibility;
}) {
  return (
    <Facts
      ruled
      rows={
        waits
          ? [
              factPlaceholder("Address", "16em"),
              factPlaceholder("Repository", "11em"),
              factPlaceholder("Config", "10em"),
              factPlaceholder("Visibility", "3.5em"),
            ]
          : [
              ["Address", addresses.project],
              ["Repository", sample.repository],
              ["Config", <code key="config">{projectConfig(builds)}</code>],
              [
                "Visibility",
                visibility === "private"
                  ? sample.visibility
                  : billing.publicVisibility,
              ],
            ]
      }
    />
  );
}

/**
 * The CI setup guide beneath the body, the family's one outbound documentation
 * link. Its address is known before any read, so it stays while the project
 * is read.
 */
function CiGuideLink() {
  return (
    <p className="fo-account-switch">
      <SiteLink href={site.publishFromCi} label="Publish from CI" />
    </p>
  );
}

/**
 * The finished project: what it publishes from, and the way into it. The route
 * resolves one project and returns a reader who cannot open it to `/dashboard`,
 * and reads the default branch's row. Open project is the one control, whether
 * creation scheduled the branch's first build or nothing is publishing, which
 * is a project that publishes with the CLI, so the page shows no terminal
 * command. While the project and its branch are read, the facts wait, and Open
 * project, which both answers hold, draws itself disabled.
 */
function ProjectCreatedBody({
  state,
  visibility,
}: {
  state: ScreenState;
  visibility: Visibility;
}) {
  if (state === "error")
    return (
      <>
        <StateMessage
          title="This project couldn’t load"
          error
          reference={failureReference}
        />
        <div className="fo-account-actions">
          <Action
            label="Try again"
            to="product/account/project-created"
            tone="primary"
            icon="retry"
            block
          />
        </div>
      </>
    );
  return (
    <>
      <ProjectFacts
        waits={state === "loading"}
        builds={state !== "empty"}
        visibility={visibility}
      />
      <div className="fo-account-actions">
        {state === "loading" ? (
          <Action label="Open project" tone="primary" disabled block />
        ) : (
          <Action
            label="Open project"
            to={openProject[state]}
            tone="primary"
            block
          />
        )}
      </div>
    </>
  );
}

/**
 * The finished project's panel. While the project is read, its title is the
 * project's name, which the answer decides, so the heading holds a bar of its
 * line height, and screen readers hear the heading name the read. Both setup
 * forms have a drawing of a private Team project. The CI setup guide sits
 * below the body except on a failed read.
 */
function ProjectCreatedPage({
  state,
  visibility = "public",
  screen,
}: {
  state: ScreenState;
  visibility?: Visibility;
  /** A drawing of one of the screen's own situations names that entry. */
  screen?: string;
}) {
  return (
    <AccountShell
      id={screen ?? stateScreenPath("product/account/project-created", state)}
      title={
        state === "loading"
          ? { bar: "min(10em, 100%)" }
          : state === "error"
            ? "Project setup"
            : sample.project + " is ready"
      }
      detail={
        state === "default"
          ? "Mokly is publishing " + defaultBranch + "."
          : undefined
      }
      identity={{ kind: "signed-in" }}
      wait={state === "loading" ? "Opening your project" : undefined}
      below={state === "error" ? undefined : <CiGuideLink />}
    >
      <ProjectCreatedBody state={state} visibility={visibility} />
    </AccountShell>
  );
}

export function ProjectCreatedScreen(_props: { viewport: Viewport }) {
  return <ProjectCreatedPage state="default" />;
}

export function ProjectCreatedEmptyScreen(_props: { viewport: Viewport }) {
  return <ProjectCreatedPage state="empty" />;
}

/** The project and its branch read: the panel in waiting form. */
export function ProjectCreatedLoadingScreen(_props: { viewport: Viewport }) {
  return <ProjectCreatedPage state="loading" />;
}

export function ProjectCreatedErrorScreen(_props: { viewport: Viewport }) {
  return <ProjectCreatedPage state="error" />;
}

/**
 * A private project, which the repository step creates on Team: its default
 * branch's first build runs, as for any project made from an installed
 * repository, and its visibility reads Private.
 */
export function ProjectCreatedPrivateScreen(_props: { viewport: Viewport }) {
  return (
    <ProjectCreatedPage
      state="default"
      visibility="private"
      screen="product/account/project-created/private"
    />
  );
}

/**
 * A private project, which the CLI form creates on Team: it has no repository
 * link. Open project leads into its empty viewer, and its visibility reads
 * Private.
 */
export function ProjectCreatedPrivateCliScreen(_props: { viewport: Viewport }) {
  return (
    <ProjectCreatedPage
      state="empty"
      visibility="private"
      screen="product/account/project-created/private-cli"
    />
  );
}
