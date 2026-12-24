import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { CloudState } from "../../../fixtures/cloud-machine";
import { paletteTabPaths } from "../../../fixtures/command-palette";
import { Brand } from "../navigation";
import { ControlPlaceholder } from "../placeholders";

import { AccountControl, accountMenuPath, signedOut } from "./account-trigger";
import type { DrawnAccount } from "./account-trigger";
import { HistoryTrigger, MoreTrigger, ShareTrigger } from "./bar-actions";
import { CloudTrigger, cloudStatusPath } from "./cloud-trigger";
import { ProjectName, ProjectTrigger, projectsPath } from "./project-trigger";

/**
 * The cloud-owned fallback header shown before the package can mount, and its
 * waiting form while the route reads the project. Waiting, a control whose
 * label the project decides draws a placeholder over its own box, and a
 * control whose label is known draws itself, disabled, as the Wait
 * composition in `folio-chrome.md` defines.
 */

/** The width of the workspace and project trigger, at the bar's size, in px. */
const projectTriggerWidth = 200;

/**
 * The fallback header: the Canvas composition of the ready bar around the
 * cloud's own mark. The full
 * bar holds the mark and the project switcher, the publication pill in the
 * middle of the bar, then the cloud of a branch with a cloud machine, History,
 * Share and the account's avatar; the
 * compact bar holds the mark, the pill and More, matching the package-slot
 * composition. Each control is the part that the published slots draw too,
 * here leading to its catalogue screen. Share keeps the secondary tone: every
 * stage it stands over offers its own card, whose action is the screen's one
 * filled action. A phone draws the compact bar only. A desktop drawing draws
 * both in one row of three groups around its one publication slot, which
 * holds a reference trigger for each composition, and the switch in
 * `viewer-bar.css` shows the parts of the composition that the bar's own width
 * holds. While the route reads the project, `waiting` draws
 * each control's waiting form: the project trigger's label is the project's,
 * so it is a placeholder, and History, Share, the account and More keep their
 * labels and are disabled. The caller passes the publication slot's own
 * waiting form.
 */
export function ViewerBar({
  viewport,
  publication,
  account,
  cloud,
  workspace,
  project,
  waiting = false,
}: {
  viewport: Viewport;
  publication: ReactNode;
  account: DrawnAccount;
  /** What the cloud machine behind the reference does, where it has one. */
  cloud?: CloudState;
  workspace: string;
  project: string;
  waiting?: boolean;
}) {
  // More starts with the machine's status, so it opens the cloud's drawing.
  const statusPath = cloud === undefined ? undefined : cloudStatusPath(cloud);
  const morePath = statusPath ?? accountMenuPath;
  if (viewport === "mobile")
    return (
      <div className="fo-top-bar">
        <Brand compact />
        <span className="fo-top-slot fo-top-grow fo-compact-publication">
          {publication}
        </span>
        <span className="fo-top-slot fo-top-trail">
          <MoreTrigger to={morePath} disabled={waiting} />
        </span>
      </div>
    );
  return (
    <div className="fo-top-bar">
      <span className="fo-top-slot">
        <Brand compact />
        <span className="fo-top-project fo-full-bar-only">
          {waiting ? (
            <ControlPlaceholder size="sm" width={projectTriggerWidth} />
          ) : account === signedOut ? (
            <ProjectName workspace={workspace} project={project} />
          ) : (
            <ProjectTrigger
              workspace={workspace}
              project={project}
              to={projectsPath}
            />
          )}
        </span>
      </span>
      <span className="fo-top-slot fo-top-grow fo-full-bar-state">
        {publication}
      </span>
      <span className="fo-top-slot fo-top-trail">
        {cloud !== undefined && (
          <span className="fo-top-fixed fo-full-bar-only">
            <CloudTrigger cloud={{ state: cloud }} to={statusPath} />
          </span>
        )}
        <span className="fo-top-fixed fo-full-bar-only fo-bar-label-only">
          <HistoryTrigger to={paletteTabPaths.history} disabled={waiting} />
        </span>
        <span className="fo-top-fixed fo-full-bar-only fo-bar-glyph-only">
          <HistoryTrigger
            to={paletteTabPaths.history}
            disabled={waiting}
            iconOnly
          />
        </span>
        <span className="fo-top-fixed fo-full-bar-only">
          <ShareTrigger
            tone="secondary"
            to="app/viewer/menus/share"
            disabled={waiting}
          />
        </span>
        <span className="fo-top-fixed fo-full-bar-only">
          <AccountControl
            account={account}
            to={accountMenuPath}
            disabled={waiting}
          />
        </span>
        <span className="fo-top-fixed fo-compact-bar-only">
          <MoreTrigger to={morePath} disabled={waiting} />
        </span>
      </span>
    </div>
  );
}
