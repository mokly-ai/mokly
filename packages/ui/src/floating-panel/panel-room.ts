/**
 * What a panel that fits its content gives to the parts in it. A part that
 * sizes itself as a share of the panel, such as Inspect's split, takes the
 * share of the panel's room, because the body's own height follows its
 * content. The stylesheet of such a part reads the room as
 * `--mbk-panel-room` on the panel. A panel that does not fit its content, such as a sheet, gives no
 * room.
 */

import { createContext, useContext } from "react";

export interface PanelRoom {
  /**
   * The height of the panel's body when the panel takes its full height, in
   * pixels, or none in a panel that does not fit its content.
   */
  room: number | undefined;
  /**
   * Take the height of the content that the current render drew at once, with
   * no motion, such as after the reader moved a part by hand. A layout effect
   * calls it.
   */
  settle(): void;
}

export const PanelRoomContext = createContext<PanelRoom>({
  room: undefined,
  settle: () => {},
});

export function usePanelRoom(): PanelRoom {
  return useContext(PanelRoomContext);
}
