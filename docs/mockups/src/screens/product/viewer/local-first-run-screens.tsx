import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import {
  configurations,
  defaultConfiguration,
  localCopy,
  localRepository,
} from "../../../fixtures/local-mode";
import { AccountShell } from "../account/account-shell";
import { ConfigPathField } from "../account/config-path-field";
import { Action } from "../page-parts";

import { LocalLinks, localPath } from "./local-viewer";
import { ProjectsPage } from "./projects-screen";

// status: "ahead" (local mode)

/**
 * The Mac app's first run with no repository, in the window's account
 * panel on the dotted canvas, as Sign in in the Mac app draws it: Choose
 * folder adds a repository, and Sign in opens Mokly's projects. After the
 * pick, the app reads the folder's configurations in the Config path field
 * of the cloud's create-project step, and the reader opens one, or adds one
 * where the folder has none. The window is signed
 * out, so the header names nobody.
 */

const copy = localCopy.firstRun;

/** The first run's drawing. */
const firstRunPath = localPath + "/first-run";

/** The window's first run, with its own entry path. */
function FirstRunPanel({
  name,
  title,
  detail,
  children,
}: {
  name?: string;
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  const screen = name === undefined ? firstRunPath : firstRunPath + "/" + name;
  return (
    <>
      <AccountShell
        id={screen}
        macApp
        title={title}
        identity={{ kind: "none" }}
        {...(detail === undefined ? {} : { detail })}
      >
        {children}
      </AccountShell>
      <LocalLinks current={firstRunPath} />
    </>
  );
}

/** Choose another folder, which opens the folder dialog again. */
function AnotherFolder() {
  return (
    <Action
      instance="local-choose-another"
      label={copy.another}
      to={firstRunPath + "/adding"}
      tone="secondary"
      block
    />
  );
}

/** No repository yet: Choose folder, and Sign in for Mokly's projects. */
export function FirstRunScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel title={copy.title}>
      <div className="fo-account-actions">
        <Action
          instance="local-choose-folder"
          label={copy.choose}
          to={firstRunPath + "/adding"}
          tone="primary"
          block
        />
        <Action
          instance="local-first-run-sign-in"
          label={copy.signIn}
          to="product/account/sign-in/mac-app"
          tone="secondary"
          icon="external"
          block
        />
      </div>
    </FirstRunPanel>
  );
}

/**
 * The configuration to open, in the Config path field of the cloud's
 * create-project step: the default name with the field's spinner while the
 * app reads the folder, then the first path found, with every path offered
 * beneath it. Open opens the checkout once the read has answered.
 */
function ConfigurationChoice({ reading }: { reading: boolean }) {
  return (
    <>
      <ConfigPathField
        value={reading ? defaultConfiguration : configurations[0]}
        found={reading ? [] : configurations}
        reading={reading}
        disabled={false}
      />
      <div className="fo-account-actions">
        <Action
          instance="local-open-configuration"
          label={copy.open}
          tone="primary"
          block
          disabled={reading}
          {...(reading ? {} : { to: localPath })}
        />
        <AnotherFolder />
      </div>
    </>
  );
}

/** The app reads the configurations of the chosen folder. */
export function FirstRunAddingScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel
      name="adding"
      title={copy.configurations}
      detail={localRepository.folder}
    >
      <ConfigurationChoice reading />
    </FirstRunPanel>
  );
}

/** The folder holds several configurations, and the reader picks one. */
export function FirstRunConfigurationsScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel
      name="configurations"
      title={copy.configurations}
      detail={localRepository.folder}
    >
      <ConfigurationChoice reading={false} />
    </FirstRunPanel>
  );
}

/**
 * Signed in with no repository yet: the Projects panel in the window, whose
 * footer adds Add repository, which opens the folder dialog.
 */
export function FirstRunSignedInScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <ProjectsPage
        state="default"
        viewport={viewport}
        screen={firstRunPath + "/signed-in"}
        macApp
        extra={
          <Action
            instance="local-projects-add-repository"
            label={localCopy.addRepository}
            to={firstRunPath + "/adding"}
            size="md"
            icon="start"
          />
        }
      />
      <LocalLinks current={firstRunPath} />
    </>
  );
}

/** The folder holds no configuration. */
export function FirstRunNoConfigurationScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel
      name="no-configuration"
      title={copy.none}
      detail={copy.noneDetail(localRepository.name)}
    >
      <div className="fo-account-actions">
        <Action
          instance="local-configuration-retry"
          label={copy.retry}
          to={firstRunPath + "/configurations"}
          tone="primary"
          icon="retry"
          block
        />
        <AnotherFolder />
      </div>
    </FirstRunPanel>
  );
}
