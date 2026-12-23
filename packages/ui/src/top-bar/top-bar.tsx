/**
 * The shell's 48px top bar, in three columns. The start column holds the
 * brand and a host's start slot; the centre column holds a host's centre
 * slot; the end column holds the end control and a host's end slot. The bar
 * holds no search, because the search filters the catalogue and stands in its
 * column. The bar has no menu, also in a static depiction: the dock's
 * Catalogue opens the catalogue's sheet.
 */

import type { ReactNode } from "react";

import { Brand } from "./top-bar-links.js";

/**
 * The containers of an embedded root's top-bar host slots. The bar places
 * `start` after the brand, `center` in its centre column, and `end` after the
 * end control.
 */
export interface TopBarHost {
  start: ReactNode;
  center: ReactNode;
  end: ReactNode;
}

export function TopBar({
  brandHref,
  end,
  host,
  interactive = true,
}: {
  /**
   * The address of the brand link, `/` by default. A bar that is not
   * interactive draws a brand without an address as a picture of itself.
   */
  brandHref?: string | undefined;
  /**
   * Not read: the bar has no menu, whose catalogue state this named. It
   * stays so that a host that passes it still compiles.
   */
  drawerOpen?: boolean;
  /** The control at the end of the bar, such as the appearance selector. */
  end?: ReactNode;
  /**
   * The containers of an embedded root's host slots. A bar with host slots
   * draws the mark alone, because the host's start slot follows it.
   */
  host?: TopBarHost | undefined;
  /**
   * Whether the brand acts, as it does by default. A static depiction that
   * runs no script sets `false`: a brand without an address is then a picture
   * of itself.
   */
  interactive?: boolean;
  /**
   * Not read: the bar has no menu, whose catalogue this named. It stays so
   * that a host that passes it still compiles.
   */
  navigationId?: string | undefined;
  /**
   * Not read: the bar has no menu, whose drawer state this received. It
   * stays so that a host that passes it still compiles.
   */
  onDrawer?: ((open: boolean) => void) | undefined;
}) {
  return (
    <header className="mbk-topbar mbk-reset">
      <div className="mbk-topbar-start mbk-reset">
        <Brand
          href={brandHref ?? (interactive ? "/" : undefined)}
          wordmark={host === undefined}
        />
        {host?.start}
      </div>
      {host ? (
        <div className="mbk-topbar-center mbk-reset">{host.center}</div>
      ) : null}
      <div className="mbk-topbar-end mbk-reset">
        {end}
        {host?.end}
      </div>
    </header>
  );
}
