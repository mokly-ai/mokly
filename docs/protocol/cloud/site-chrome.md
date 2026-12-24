# Site Chrome

This is the chrome sub-contract of [Site](./site.md): the header, the menu,
the footer, the scheme control and the zoom control that every page shares. The
header is the tool bar of the depicted design file, and the footer is its last
frame. [Site design](./site-design.md) owns their look and the brand.

## Shared Header And Footer

Every page renders the same header and footer around one `main` landmark.

- Brand: the Mokly mark beside the wordmark. The brand links Home with the
  accessible name "Mokly home". In the mobile header the brand shows the mark
  alone where the bar cannot hold the wordmark beside Get started and the
  menu control, and keeps its name.
- Desktop header, in reading order: the brand; the file title
  `mokly.ai — <page>` with a `main` branch chip; **Docs**, **Changelog**,
  **Gallery**, **Pricing** and **GitHub**; and the filled **Get started →**.
  The header has no tool glyphs, no search and no scheme control. As the page
  narrows, the branch chip leaves the row first, then the file title. Both
  leave before any link does.
- Mobile header (below 768px): the brand, **Get started →** and a control
  named "Menu". The control opens a modal dialog named "Menu": a sheet that
  drops below the bar over the dimmed page and lists **Docs**, **Changelog**,
  **Gallery**, **Pricing**, **GitHub** and **Get started →**. Its "Close
  menu" control takes the menu control's place and focus. That control,
  Escape and a press on the dimmed page close the menu and return focus to the
  menu control.
  Widening to the desktop header or leaving the page also closes it.
- On documentation routes narrower than 1024px, under either header, the docs
  sub-bar sits below the bar, as
  [Site docs layout](./site-docs-layout.md#narrow-widths) defines.
- Footer, in reading order: the brand, the line stating the Mokly CLI is open
  source under the MIT license, and the scheme control; then two link groups,
  Product (**Home**, **Docs**, **Changelog**, **Gallery**, **Pricing**) and
  Legal (**Terms**, **Privacy**, **Complaints**, **Security**). A status bar
  under the footer depicts the file, with its title and the people in it, and
  holds the zoom control.
- A skip link to `#main` is the first focusable element. The current route's
  header, menu and footer links carry `aria-current="page"`; a docs page marks
  **Docs**. Every link and control has a visible focus ring and a target of at
  least 44px. Reading order is header, main, footer on every viewport.

The file title, and the file and the people in the status bar, are depictions,
so the [accessibility rules](./site.md#accessibility) of Site apply to them. The
[action targets](./site.md#get-started) are in Site too.

## Scheme Control

The footer of every page holds the scheme control: a radio group named "Color
scheme" with **Light** and **Dark**. The page has no other scheme control.

- With no kept choice, the page follows the reader's system scheme, and the
  control checks the scheme in use.
- A choice applies at once, and the site keeps it in `localStorage` on that
  device. A kept choice applies before each page first paints, so no page
  shows the other scheme first.
- `?scheme=light` or `?scheme=dark` selects that scheme for one page view, for
  screenshots. The site does not keep it, does not add it to its links and
  leaves it out of canonical addresses. Carrying the parameter across links was
  rejected, because it changes every canonical address.
- The site sets no cookie for the choice. Without script, the page follows the
  system scheme and the control does not show.

## Zoom Control

The status bar of every page holds the zoom control: a group named "Zoom" with
**Zoom out**, the zoom level and **Zoom in**. It zooms the whole page, as the
browser's own zoom does.

- The steps are 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250 and 300%.
- The zoom level shows the current step. A press on it returns the page to
  100%, and its name, such as `Zoom to 100%, now 125%`, names the current step.
  The Mokly viewer's zoom level works in the same way. A separate Reset button
  was rejected, because the control would change its width.
- A zoomed page takes the layout that the browser's own zoom would give it, so
  the layout follows the window's width divided by the zoom. Scaling the
  desktop layout alone was rejected, because its parts overlap from 150%.
- Zoom in stops at the last step that leaves the layout at least 320px wide. A
  window that becomes too narrow for the kept step shows the largest step that
  fits. A step at its end is disabled and keeps its focus.
- Where the browser does not shrink small text with the page, as in Safari,
  Zoom out stops at 75%, because the text would overlap below it.
- The control keeps its place in the window as the page zooms.
- A page prints at 100%, as with the browser's own zoom, and the reader keeps
  the zoom and the place in the page.
- The site keeps the zoom in `localStorage` on that device, and it applies
  before each page first paints.
- The browser's own zoom and its keys stay as they are. A web page cannot read
  or set that zoom, so the two multiply and the zoom level names the site's
  zoom only.
- Without script, the page shows at 100% and the control does not show.
