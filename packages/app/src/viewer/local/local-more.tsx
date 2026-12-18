import { Icon } from "../../components/icons";
import { AccountRows } from "../account-menu";
import { MenuList } from "../menu-list";
import type { MenuItem } from "../menu-list";
import { MoreMenuFrame, MoreSheetFrame } from "../more-frame";

import type { LocalSlotInput } from "./local-bar";
import { LocalGlyph } from "./local-glyphs";

/**
 * More's own rows in local mode: the repository in the cloud's project row,
 * which opens Repositories, and Sign in while the app is signed out, which
 * opens the approval page in the browser.
 */
function moreItems(input: LocalSlotInput): MenuItem[] {
  const repository: MenuItem = {
    kind: "action",
    id: "repository",
    label: input.repository.name,
    glyph: <LocalGlyph name="folder" />,
    onSelect: () => input.onPanel("repositories"),
  };
  const { identity } = input;
  if (identity.kind !== "signed-out") return [repository];
  return [
    repository,
    {
      kind: "action",
      id: "sign-in",
      label: "Sign in",
      glyph: <Icon name="external" />,
      onSelect: () => {
        input.onMoreOpen(false);
        identity.onSignIn();
      },
    },
  ];
}

/**
 * More's rows: its own rows, then, while signed in, a hairline and the
 * account rows. While the session read runs or fails, the repository row is
 * More's one row.
 */
function MoreRows({ input }: { input: LocalSlotInput }) {
  const { identity } = input;
  return (
    <>
      <MenuList label="More" items={moreItems(input)} />
      {identity.kind === "signed-in" && (
        <>
          <span className="fo-canvas-menu-rule" />
          <AccountRows reader={identity.reader} actions={identity.actions} />
        </>
      )}
    </>
  );
}

/** Local mode's More on the compact bar, which opens on the repository row. */
export function LocalMoreMenu({ input }: { input: LocalSlotInput }) {
  return (
    <MoreMenuFrame
      open={input.moreOpen}
      another={input.menuOpen && !input.moreOpen}
      onOpenChange={input.onMoreOpen}
      slotRef={input.refs.more}
      first="repository"
    >
      <MoreRows input={input} />
    </MoreMenuFrame>
  );
}

/** Local mode's More on a touch viewport, as the bottom sheet. */
export function LocalMoreSheet({ input }: { input: LocalSlotInput }) {
  return (
    <MoreSheetFrame onClose={() => input.onMoreOpen(false)} first="repository">
      <MoreRows input={input} />
    </MoreSheetFrame>
  );
}
