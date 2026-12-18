import { Popover } from "@firna/ui/popover";

import { Icon } from "../../components/icons";
import { AccountRows } from "../../viewer/account-menu";
import type { AccountReader } from "../../viewer/account-menu";
import type { BarPlacement, MoreAction } from "../../viewer/bar";
import { BarAction } from "../../viewer/chrome";
import { ShareGlyph } from "../../viewer/glyphs";
import { MenuList } from "../../viewer/menu-list";
import type { MenuItem } from "../../viewer/menu-list";
import { menuPopover } from "../../viewer/menu-popover";
import { MoreMenuFrame, MoreSheetFrame } from "../../viewer/more-frame";
import type { PanelId } from "../../viewer/selection";

import type { SlotInput } from "./slots";

/** An action of More's own, above the account rows. */
type OwnAction = Exclude<MoreAction, "account">;

/** What More's own rows read of the viewer's slot input. */
export interface MoreRowsInput {
  placement: BarPlacement;
  workspace?: string;
  project: { name: string };
  shareable: boolean;
  onPanel: (panel: PanelId) => void;
}

/**
 * More's row for one action it carries: the same overlay as the action's own
 * trigger, opened under the action's name, so focus can return to whichever
 * control carries the action when the overlay closes.
 */
function moreRow(input: MoreRowsInput, action: OwnAction): MenuItem {
  switch (action) {
    case "projects":
      return {
        kind: "action",
        id: "projects",
        label: input.workspace
          ? input.workspace + " / " + input.project.name
          : input.project.name,
        glyph: <Icon name="project" />,
        onSelect: () => input.onPanel("projects"),
      };
    case "history":
      return {
        kind: "action",
        id: "history",
        label: "History",
        glyph: <Icon name="history" />,
        onSelect: () => input.onPanel("history"),
      };
    case "share":
      return {
        kind: "action",
        id: "share",
        label: "Share",
        glyph: <ShareGlyph />,
        disabled: !input.shareable,
        onSelect: () => input.onPanel("share"),
      };
  }
}

/** More's own rows, one for each action the placement gives it, in its order. */
export function moreItems(input: MoreRowsInput): MenuItem[] {
  return input.placement.more
    .filter((action): action is OwnAction => action !== "account")
    .map((action) => moreRow(input, action));
}

/**
 * More's rows: its own actions, then a hairline and the account rows, which
 * the placement gives More on the compact bar.
 */
function MoreRows({
  input,
  rows,
  reader,
}: {
  input: SlotInput;
  rows: readonly MenuItem[];
  reader: AccountReader;
}) {
  const account = input.placement.more.includes("account");
  return (
    <>
      <MenuList label="More" items={rows} />
      {account && (
        <>
          <span className="fo-canvas-menu-rule" />
          <AccountRows reader={reader} actions={input.account} />
        </>
      )}
    </>
  );
}

/** The row that More opens on: its first own action, else Settings. */
function firstRow(rows: readonly MenuItem[]): string {
  return rows[0]?.id ?? "settings";
}

/**
 * The compact bar's one menu of the actions that the placement gives More,
 * in the shared More frame. `reader` is who the account rows name.
 */
export function MoreMenu({
  input,
  reader,
}: {
  input: SlotInput;
  reader: AccountReader;
}) {
  const rows = moreItems(input);
  return (
    <MoreMenuFrame
      open={input.moreOpen}
      another={input.menuOpen && !input.moreOpen}
      onOpenChange={input.onMoreOpen}
      slotRef={input.refs.more}
      first={firstRow(rows)}
    >
      <MoreRows input={input} rows={rows} reader={reader} />
    </MoreMenuFrame>
  );
}

/** More on a touch viewport, in the shared sheet frame. */
export function MoreSheet({
  input,
  reader,
}: {
  input: SlotInput;
  reader: AccountReader;
}) {
  const rows = moreItems(input);
  return (
    <MoreSheetFrame
      onClose={() => input.onMoreOpen(false)}
      first={firstRow(rows)}
    >
      <MoreRows input={input} rows={rows} reader={reader} />
    </MoreSheetFrame>
  );
}

/**
 * More while the route reads the project: the same popover's trigger, closed
 * and with nothing to list, so it keeps the place the menu gives it, and
 * waits there, disabled.
 */
export function MoreMenuWait() {
  return (
    <Popover
      {...menuPopover}
      label="More"
      open={false}
      trigger={() => (
        <BarAction label="More" popup="menu" chevron slot="more" waiting />
      )}
    >
      {null}
    </Popover>
  );
}
