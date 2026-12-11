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
import { site } from "../../../fixtures/site";
import { Action, Facts, SiteLink, StateMessage } from "../page-parts";
import { ControlPlaceholder, factPlaceholder, TextBar } from "../placeholders";

import { AccountShell } from "./account-shell";

/** The default branch the project's first build publishes. */
const defaultBranch = builds.setup.reference.name;

/**
 * The facts the finished project is set up from, or their waiting form. A
 * project that `builds` came from the repository step, and one that cannot
 * came from the CLI form.
 */
function ProjectFacts({ waits, builds }: { waits: boolean; builds: boolean }) {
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
              ["Visibility", billing.publicVisibility],
            ]
      }
    />
  );
}

/**
 * The two commands that publish a project from a terminal: sign in, then
 * publish. The CLI uses Mokly's own address unless it is given another, so
 * neither command needs one. Only a project that publishes with the CLI shows
 * them, so while the project is read, the box holds a bar for each line.
 */
function CliCommands({ waits }: { waits: boolean }) {
  return waits ? (
    <div className="fo-note fo-wait-lines">
      <TextBar className="fo-note-detail" width="12em" />
      <TextBar className="mono-value" width="11em" />
      <TextBar className="mono-value" width="12em" />
    </div>
  ) : (
    <div className="fo-note">
      <span className="fo-note-detail">Publish from your terminal</span>
      <code className="mono-value">npx mokly login</code>
      <code className="mono-value">npx mokly publish</code>
    </div>
  );
}

/**
 * The finished project: what it publishes from, and the way into it. The route
 * resolves one project and returns a reader who cannot open it to `/dashboard`,
 * and reads the default branch's row. When creation scheduled the branch's
 * first build, Open project leads to the viewer where it runs and the CI guide
 * stays the other way; when nothing is publishing, which is a project that
 * publishes with the CLI, the two commands come first and the guide leads the
 * controls. While the project and its branch are read, the facts wait and the
 * branch decides whether the commands show and which controls there are, so
 * the commands' box holds bars and two placeholders hold the controls' boxes,
 * the layout of the project that publishes with the CLI.
 */
function ProjectCreatedBody({ state }: { state: ScreenState }) {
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
      <ProjectFacts waits={state === "loading"} builds={state !== "empty"} />
      {state === "loading" ? (
        <>
          <CliCommands waits />
          <div className="fo-account-actions">
            <ControlPlaceholder />
            <ControlPlaceholder />
          </div>
        </>
      ) : state === "empty" ? (
        <>
          <CliCommands waits={false} />
          <div className="fo-account-actions">
            <Action
              instance="project-created-guide"
              label="Publish from CI"
              tone="primary"
              icon="external"
              block
            />
            <Action
              label="Open project"
              to="product/viewer/standalone/empty"
              tone="secondary"
              block
            />
          </div>
        </>
      ) : (
        <div className="fo-account-actions">
          <Action
            label="Open project"
            to="product/viewer/standalone/publish/publishing"
            tone="primary"
            block
          />
        </div>
      )}
    </>
  );
}

/**
 * The finished project's panel. While the project is read, its title is the
 * project's name, which the answer decides, so the heading holds a bar of its
 * line height, and screen readers hear the heading name the read.
 */
function ProjectCreatedPage({ state }: { state: ScreenState }) {
  return (
    <AccountShell
      id={stateScreenPath("product/account/project-created", state)}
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
      below={
        state === "default" ? (
          <p className="fo-account-switch">
            <SiteLink href={site.publishFromCi} label="Publish from CI" />
          </p>
        ) : undefined
      }
    >
      <ProjectCreatedBody state={state} />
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
