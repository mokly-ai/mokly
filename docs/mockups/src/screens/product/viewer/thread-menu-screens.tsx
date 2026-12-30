import { Archive, GitBranch, Pencil } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { CSSProperties, ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { OptionsList } from "../../../entries/forms/options-list.mockup";
import { Panel } from "../../../entries/layout/panel.mockup";
import { branches } from "../../../fixtures/publications";
import {
  heroThread,
  mainBranchName,
  threadCopy,
  threads,
  threadsPath,
} from "../../../fixtures/threads";
import { iconSize, iconStroke } from "../icons";
import { Action } from "../page-parts";

import { Popover } from "./account-menu";
import { Menu } from "./menu-rows";
import type { DrawnRow } from "./menu-rows";
import { ThreadsLayer } from "./threads-layer";
import { ThreadsPage } from "./threads-page";
import { threadMenuPath, ThreadsPanel } from "./threads-panel";
import type { ThreadEdit } from "./threads-panel";

/**
 * A thread's menu, which the row's three-dot control opens, and what its
 * actions open: the title's field in the row, and the list of the project's
 * branches. Archive takes the thread from the list at once, and the command
 * palette still finds it. A desktop opens the menu and the list at the row's
 * end; a phone opens each as a bottom sheet over the sheet of the threads.
 */

const renamePath = threadMenuPath + "/rename";
const branchPath = threadMenuPath + "/branch";

/** A glyph of the menu that the product's icon set has no name for. */
function Glyph({ shape: Shape }: { shape: LucideIcon }) {
  return (
    <Shape
      size={iconSize.row}
      strokeWidth={iconStroke}
      color="currentColor"
      aria-hidden
    />
  );
}

const rows: readonly DrawnRow[] = [
  {
    id: "rename",
    label: threadCopy.rename,
    glyph: <Glyph shape={Pencil} />,
    to: renamePath,
  },
  {
    id: "branch",
    label: threadCopy.changeBranch,
    glyph: <Glyph shape={GitBranch} />,
    to: branchPath,
  },
  {
    id: "archive",
    label: threadCopy.archive,
    glyph: <Glyph shape={Archive} />,
  },
];

/** The branches that the thread can take, its own first and checked. */
function BranchList({ anchored }: { anchored: boolean }) {
  const other = branches
    .filter(({ name }) => name !== mainBranchName)
    .map(({ id, name }) => {
      const thread = threads.find(({ branch }) => branch === name);
      return {
        id,
        label: name,
        ...(thread === undefined
          ? {}
          : { detail: threadCopy.taken(thread.title), disabled: true }),
      };
    })
    .toSorted((a, b) => Number("disabled" in a) - Number("disabled" in b));
  return (
    <OptionsList
      moklyInstance="thread-branch"
      label={threadCopy.changeBranch}
      search={threadCopy.searchBranches}
      selected={heroThread.id}
      options={[{ id: heroThread.id, label: heroThread.branch }, ...other]}
      {...(anchored ? { anchored: true } : {})}
    />
  );
}

/**
 * Where a layer opens over the canvas: under the row of Cal's thread, which
 * stands after the default branch's row, in the panel's grid of an 8px
 * inset, a 44px head, 8px of padding and 27px rows.
 */
const underRow = {
  "--fo-thread-top": "calc(var(--mk-layout-topbar) + 116px)",
} as CSSProperties;

/** The panel with the row's control open, and what it opened. */
function RowLayer({
  viewport,
  screen,
  title,
  desktop,
  phone,
}: {
  viewport: Viewport;
  screen: string;
  title: string;
  desktop: ReactNode;
  phone: ReactNode;
}) {
  const edit: ThreadEdit = { id: heroThread.id, kind: "menu" };
  if (viewport === "mobile")
    return (
      <ThreadsLayer viewport={viewport} screen={screen} edit={edit} sheet>
        <Panel
          moklyInstance="panel-thread-menu"
          label={title}
          header={<h1 className="fo-viewer-panel-title">{title}</h1>}
          actions={
            <Action
              instance="thread-menu-close"
              label={threadCopy.box.close}
              tone="quiet"
              size="sm"
              to={threadsPath}
            />
          }
        >
          {phone}
        </Panel>
      </ThreadsLayer>
    );
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={screen}
      threads={<ThreadsPanel current={heroThread.id} edit={edit} />}
      layer={
        <div className="fo-thread-menu-layer" style={underRow}>
          {desktop}
        </div>
      }
    />
  );
}

/** The menu: Rename, Change branch and Archive. */
export function ThreadMenuScreen({ viewport }: { viewport: Viewport }) {
  const menu = (marked: boolean) => (
    <Menu
      label={threadCopy.more(heroThread.title)}
      rows={rows}
      {...(marked ? { marked: "rename" } : {})}
    />
  );
  return (
    <RowLayer
      viewport={viewport}
      screen={threadMenuPath}
      title={heroThread.title}
      desktop={
        <Popover
          label={threadCopy.more(heroThread.title)}
          place={{ top: 0, left: 0, width: 190 }}
        >
          {menu(true)}
        </Popover>
      }
      phone={<div className="fo-canvas-menu-sheet">{menu(false)}</div>}
    />
  );
}

/** Rename: the title's field in the thread's own row. */
export function ThreadRenameScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={renamePath}
      threads={
        <ThreadsPanel
          current={heroThread.id}
          edit={{ id: heroThread.id, kind: "rename" }}
        />
      }
    />
  );
}

/**
 * Change branch: the project's branches with the thread's own checked. A
 * branch of another thread names that thread and refuses the press.
 */
export function ThreadBranchScreen({ viewport }: { viewport: Viewport }) {
  return (
    <RowLayer
      viewport={viewport}
      screen={branchPath}
      title={threadCopy.changeBranch}
      desktop={
        <div className="fo-thread-branches">
          <BranchList anchored />
        </div>
      }
      phone={<BranchList anchored={false} />}
    />
  );
}
