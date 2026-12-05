/**
 * The expected markup of a file's card in the comparison evidence tests: the
 * glyphs of a card's header, a part of a folder or a selector, a card's
 * title, and a static card in its list item.
 */

import { renderToStaticMarkup } from "react-dom/server";

import { CanvasIcon } from "../src/icons/canvas-icons.js";

/** The glyphs of a card's header: the toggle's chevron and a static card's file. */
export const CHEVRON = renderToStaticMarkup(
  <CanvasIcon name="chevron" size={14} />,
);
const DOCUMENT = renderToStaticMarkup(<CanvasIcon name="document" size={14} />);

/** One part of a folder or a selector, between which a line may break. */
export const part = (text: string) =>
  `<span class="mbk-evidence-part mbk-reset">${text}</span>`;

/** A card's title: the file's name, a space, then its one-part folder. */
export const title = (name: string, folder: string) =>
  `<span class="mbk-evidence-file-title mbk-reset"><span class="mbk-evidence-file-name mbk-reset">${name}</span> <span class="mbk-evidence-file-folder mbk-reset">${part(folder)}</span></span>`;

/** A static card in its item: the file glyph, a space, then the title. */
export const staticItem = (name: string, folder: string) =>
  `<li class="mbk-reset"><div class="mbk-evidence-file mbk-reset"><div class="mbk-evidence-file-head mbk-reset">${DOCUMENT} ${title(name, folder)}</div></div></li>`;
