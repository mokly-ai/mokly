import type { Viewport } from "@mokly/mokly";

import {
  localCopy,
  localRepository,
  outsideGitFolder,
} from "../../../fixtures/local-mode";
import { Action } from "../page-parts";

import {
  AnotherFolder,
  ConfigurationChoice,
  FirstRunPanel,
  firstRunPath,
} from "./local-first-run-screens";

// status: "ahead" (local mode)

/**
 * What the account panel of an add says when a folder does not add: a folder
 * in no Git repository, a folder that the app could not read, and a
 * repository that the app could not save. Each stands in the place of the
 * step that the read or the add would have shown.
 */

const copy = localCopy.firstRun;

/** The page of the folder failures, under the first run. */
export const folderPath = firstRunPath + "/folder";

/**
 * The chosen folder is in no Git repository: the panel names the folder,
 * and Choose another folder is the one way on.
 */
export function FirstRunNotRepositoryScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel
      name="folder"
      page={folderPath}
      title={copy.notRepository}
      detail={outsideGitFolder}
    >
      <div className="fo-account-actions">
        <AnotherFolder tone="primary" />
      </div>
    </FirstRunPanel>
  );
}

/**
 * The app could not read the chosen folder: Try again reads the same folder
 * again, and Choose another folder opens the folder dialog.
 */
export function FirstRunUnreadableScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel
      name="folder/unreadable"
      page={folderPath}
      title={copy.unreadable}
    >
      <div className="fo-account-actions">
        <Action
          instance="local-folder-retry"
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

/**
 * The app could not save the repository: the configuration step stays, with
 * the chosen configuration, and the cause stands above Open.
 */
export function FirstRunAddRefusedScreen(_props: { viewport: Viewport }) {
  return (
    <FirstRunPanel
      name="folder/add-refused"
      page={folderPath}
      title={copy.configurations}
      detail={localRepository.folder}
    >
      <ConfigurationChoice reading={false} refused />
    </FirstRunPanel>
  );
}
