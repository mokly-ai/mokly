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
import { AgentSetup } from "./agent-setup";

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
 * and reads the default branch's row. Open project leads, whether creation
 * scheduled the branch's first build or nothing is publishing, which is a
 * project that publishes with the CLI. Set up with an agent follows it with the
 * setup prompt for the project's config path, the page's one terminal command.
 * While the project and its branch are read, the facts wait, Open project,
 * which both answers hold, draws itself disabled, and the prompt waits for the
 * config path. A copy of the prompt that the browser refused is said above
 * Copy prompt.
 */
function ProjectCreatedBody({
  state,
  visibility,
  refused,
}: {
  state: ScreenState;
  visibility: Visibility;
  refused: boolean;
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
      {state === "loading" ? (
        <AgentSetup waiting />
      ) : (
        <AgentSetup
          configPath={projectConfig(state !== "empty")}
          refused={refused}
        />
      )}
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
  refused = false,
  screen,
}: {
  state: ScreenState;
  visibility?: Visibility;
  /** Whether the browser refused the copy of the setup prompt. */
  refused?: boolean;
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
      <ProjectCreatedBody
        state={state}
        visibility={visibility}
        refused={refused}
      />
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

/**
 * The finished project after the browser refused the copy of the setup prompt:
 * the prompt stays on screen, and Copy prompt keeps its label beneath the
 * sentence that says how to copy it by hand.
 */
export function ProjectCreatedCopyRefusedScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ProjectCreatedPage
      state="default"
      refused
      screen="product/account/project-created/copy-refused"
    />
  );
}
