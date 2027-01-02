# Viewer Compositions

Status: A held touch on the publication pill still draws the press fill with the Button's rounded corners, and on a phone the fill reaches 2px past the frame, until the follow-up item for the press fill (`plans/follow-ups/pill-press-fill-misses-frame.md`) draws it in the frame's shape.

The compositions of the viewer and of the surfaces layered over it, from
[Folio chrome](./folio-chrome.md): the stage, the viewer top bar, the
publication pill, the panel, the publication row, the build card, the settings
dialog and its mobile layer. They use the
density and discipline rules of Folio chrome, take their colours and type from
the Canvas roles of [Design tokens](./design-tokens.md), and their controls
follow [Shared controls](./shared-controls.md). Shared forms, states and
write-failure fragments remain in Folio chrome. The host contract is in
[Viewer host](./viewer-host.md), the cloud controls in the package's slots in
[Viewer chrome](./viewer-chrome.md), the menus and their composition in
[Viewer chrome: account menu](./viewer-chrome-account.md#composition), the
check card in [Viewer chrome: check slot](./viewer-chrome-check.md#composition),
and the panes the
dialog and the layer host in [Settings dialog](./settings-dialog.md).

## Compositions

**Depth**. A surface that floats over the canvas takes a hairline and the
12px `radius.float`. A card on the canvas takes the float shadow,
`shadow.float`, and a panel or the dialog over it takes the deep shadow,
`shadow.deep`, over the Overlay scrim, with no blur, so the canvas still reads
beneath it. The Floating and Overlay roles of
[Design tokens](./design-tokens.md#radius-elevation-and-focus) give the
values.

**Stage**. The published viewer fills the available height and owns its top bar,
catalogue and stage. Cloud composes the project into `topBarStart`, the
publication into `topBarCenter` and the trailing actions into `topBarEnd`. The
package bar draws the surface, the hairline and the padding around the cloud
slots, so the bar reads as one surface in both schemes. The package's interface
takes the app's scheme, the `theme` the [package host
contract](./viewer-host.md#package-host) passes it, so its own neutrals and the
cloud slots it holds read as one surface; the preview documents keep their own
schemes. Non-ready publication and access states replace the package with one
centered cloud card on the cloud's own canvas: the `background` with a `dot`
grid on a 24px pitch. A State card, its waiting form and a build card float on
it with the float shadow. An overlay or settings dialog makes the viewer beneath
inert and keeps the document's single `main` and `h1` above it.

**Viewer top bar**. The application header, and the only cloud navigation the
product has. When the bar's own width fits the five cloud targets beside the package
controls, they fill the package's 48px row in three columns: the package's mark,
then `topBarStart` with the workspace/project switcher; `topBarCenter` with the
publication pill in the middle of the bar, and the pull request's GitHub link and
View latest beside it when each applies; then the package's end control, and
`topBarEnd` with History, Share and the account's avatar. The package's search
stands in the catalogue. The two outer columns are equal, so the pill stays in the
middle. The project switcher gives up its width first; inside the centre's room
the pill's short SHA and its divider give way, then the reference, down to the
pill's floor, and the controls keep their width. With the widest centre, a pull request's pill beside
GitHub and View latest, the pill cuts a long reference near the switch width with
the Mac window's buttons. As the full bar narrows, the pill drops its short SHA
together with the divider before it. A narrower bar, as on mobile, cannot fit those five cloud targets, so
`topBarStart` stays empty, `topBarCenter` keeps only the pill, which starts right
after the mark and takes the free room, and `topBarEnd` carries one quiet **More**
trigger with a chevron. Its rows are the current project, History and Share, which
open the same overlays as the desktop controls, then the account rows; dismissal
returns focus to the action's current trigger, as [Viewer
chrome](./viewer-chrome.md#slot-inventory) defines. Non-ready cloud-owned stages use
the same order around the cloud's Mokly mark in three groups, rather than inventing
package navigation: the mark and the project, the centred pill, then the actions, or
the mark, the pill and **More** in the compact form. The project switcher, the
publication pill, History and **More** are `quiet` registered Buttons, so the bar
reads as one control strip. The project switcher is one Button labelled with the
project, with the workspace as its muted `lead` before a slash, and the switcher's
up-down chevron, on one line, so a press anywhere on `workspace / project` opens the
projects. The workspace gives up its width before the project does, and the whole
`workspace / project` is the Button's accessible name and tooltip. History is a
square quiet Button that draws the history glyph alone, a clock with a back arrow,
18px in the bar's 30px box. Its accessible name is `History`. On hover and on
keyboard focus it shows the [key tooltip](../mokly-shell-key-sheet.md#key-hints)
below it, with its name and Shift+H, the [host key](./viewer-host.md#host-keys) that
opens it. The cloud's own bar, where no host key acts, shows the name alone.
Decision by Cal on 2026-12-24: the clock alone at every width, larger than the bar's
other icons, not a label beside the clock. **More** carries the switcher's
chevron. Share is the screen's one filled action on the ready
viewer: the `primary` tone, which Canvas paints `signalFill` with `onSignalFill`
text. Under a panel, a sheet or the dialog, and over a non-ready stage, Share keeps
the `secondary` tone, because the layer or the stage card owns the screen's filled
action. The bar stays in one row. A narrower bar uses the compact composition
described above. The compact row keeps the current publication, the package's own
controls and **More** visible, while the menu gives every grouped action a 44px
target. The document's `h1` is the project and its selected publication, carried by
the chrome and visually hidden, because the triggers already name both and a second
visible title would repeat them.

**Publication pill**. The branch or pull request and what the stage shows of it,
as one quiet registered Button that draws them as its content, so a press
anywhere on the pill, its hairline included, opens the palette's Threads tab and never
moves the Mac window. The pill is a rounded frame on `surfaceMuted` with a hairline
and the 8px chrome radius, 32px tall and 40px on a phone, where the Button keeps
its 44px target; the Button has no frame of its own. Hover darkens the fill to
the ink at 5% over `surfaceMuted`, or 7% while pressed, and the hairline to its
divider's stronger line. The keyboard's focus turns the hairline into a 1px
`focus` line with a 3px glow around it, `accentSolid` at 35%, and no part of
the bar cuts the glow. Decision: a line with a glow, rather than the glow
alone, which is under 3:1 on the bar, or a 2px line inside the frame. The full pill of a thread draws
its title and its branch. Every other full pill draws the reference's glyph,
branch or pull request, the reference, a short divider, the short SHA of the commit that
the stage shows in muted mono and a trailing chevron in muted ink. A pending
[View latest](./viewer-chrome-live-stage.md#the-newest-commit) keeps that SHA
until the new screens install. The divider
and the SHA stand only where the stage shows a commit. No pill names a state,
an author or a date, as the
[slot inventory](./viewer-chrome.md#slot-inventory) says. The compact pill draws
the glyph, the reference's compact name, a pull request's number or a branch's
last segment, and the chevron. A branch reads in regular mono at the `ui`
size, as a reference does; a pull request keeps its number in semibold before
its title in sans. The Button's name and the pill's tooltip are the whole
reference and the short SHA, separated by a comma, so they hold every word
that the pill shows. While a read decides the reference, the pill holds no
control and takes the bar's surface: it draws the loaded pill of its bar, with
placeholders in the glyph's and the reference's own frames, a bar in the SHA's
place on the full bar, and the chevron. A name standing in for a reference
no read has reached, such as This build, draws no glyph and reads in sans.
Decision: the whole pill is one Button (decision 39, option B), so it has no
dead area and can draw the branch in mono; a second control for the branch was
rejected, because one action would then have two tab stops.

**Panel**. The registered `panel` frame, which the project
switcher, the palette and share open over the stage. Desktop is a centered modal at most 480px wide and 76vh
tall. Mobile is a bottom sheet: full width, flush to the
bottom edge, 16px radius on its top corners only, at most 84vh, with a 36 by
4px grab handle centered above its bar. Both take a sticky bar at least 52px
tall, padded 8px above and below, 20px at the start and 12px at the end,
hairline-bottomed, holding the panel's `h1` in the 15px `uiTitle` size on the
left, with History's branch beside it in mono, and a compact quiet Close on the
right. The palette draws its search field in the bar in place of the visible
title, up to Close, and the title stays the document's heading for assistive
technology; the field is disabled, and fades, until there is something to
search. On desktop only, and only where an input can hover, as a mouse or a trackpad
does, a key strip on `surfaceMuted` under a hairline ends the
palette below its body, and its hints, `↑` `↓` Move, `↵` Open and `esc` Close,
set each key in an 18px mono cap before the action in muted `uiSmall` text.
The body scrolls, padded 16px above and 20px at the sides and below,
or 32px below on a phone, with 20px between its groups. No part of a panel is
past the end of its frame: the bar stays, with the palette's tabs, and the
body, or the palette's results, scrolls to the last control. A group's label is
uppercase mono in muted ink. A state inside a panel sits in a well on
`surfaceMuted` with the 12px radius and no border, because the panel is
already its frame. Share sets its link and Copy link in one row, level with
each other, and a phone sets Copy link at the panel's width under the link.
A panel never nests a second panel or a dialog.

**Publication row**. The rows that the palette, the projects and the share
panel list, built from the shared list rows at panel density with no hairline
between them but under History's
[pinned row](./viewer-history.md#the-history-tab): the ref, or the commit's
title or time, as a 13px medium title, 14px on a phone, and a 12px muted line
beneath. A History row has no status dot, its line names the author and the
time, and the short SHA stands in mono before the row's end. A
row of a thread shows the avatar of its person, its title and its branch. A
row of a branch or a pull request has no dot and names no state: its line
holds a pull request's author and the short SHA, or the SHA alone. A branch reads in mono, as a reference
does, at 13px also on a phone; a pull request keeps its number in semibold and
its title in sans. A row that leads somewhere is one link, and a Share row
that chooses its screen is one button, each over its whole frame as the Record
row is, with no trailing label. The row's end, its mark, sits in a column of
one width, empty on the other rows, so the SHAs line up. The rows of the Threads tab are grouped under the uppercase
group label — the threads with the default branch first, then the branches and
the pull requests that belong to no thread — and a group named after something the user wrote, such as a workspace, takes a
sentence-case label instead, because uppercasing a name the user chose changes
it. A row that cannot be opened links to its details instead. The row the
reader is already on is no link or button. It takes a neutral fill, the `text`
ink at 8% with no hue of its own, with the 8px chrome radius, and at its end it carries its mark in semibold `signalDeep`: `Current` in the Threads tab and the projects panel, and `Selected` on Share's chosen screen. History's current
commit carries `Current` in place of its status, and stays a link until the
address names its commit. History's one status, Build failed or Upload failed,
stands in the same column in the danger ink.

**Build card**. One [cloud build](./viewer-builds.md) in the stage, drawn in
place of the State card and at most 760px wide: a `surface` card that floats on
the canvas with the 12px radius, a hairline and the float shadow, in three
hairline-separated bands. The head holds the 15px semibold title, the
reference line — the branch or pull request glyph, the reference in medium ink
and its short SHA in mono — and an optional 13px muted line, with the card's
one action on the head's trailing edge, wrapping beneath the text when the
width runs out. The title and the line form the head's message, which a failed
build announces as its [alert](./viewer-builds.md#build-card). The reference
follows the message in reading order, and the summary's grid sets it between
the title and the line on screen, one 4px step from each, so neither the
reference nor the action is part of the alert. The action column shrinks with
the head: a refusal's line wraps inside it. Its control uses the shared
[**Control with guide** fragment](./folio-chrome.md#compositions);
refusal guide choices belong to [Viewer builds](./viewer-builds.md#build-card).
Nothing in the head passes the card's edge at 320px with 200% text. The title
takes focus after Cancel, as a focus target out of the tab order
(`tabindex="-1"`), and draws the token outline of the
[shared focus rule](./design-tokens.md#radius-elevation-and-focus). It keeps
`radius.tight` around its own text; focus after a pointer press draws no
outline.
The steps band sets Check out, Install and Publish in three equal
columns, each a decorative status dot and the step's 13px name over its 12px
muted state, and the current step's name is semibold.
The output band's group label sits over the log: 12px mono text on
`surfaceMuted` in a 10px-radius box at most 22rem tall (18rem on mobile), whose
reversed column opens on the newest line and scrolls back from it. Command and result lines are muted, other output takes the ink, long lines
wrap, and the elision line is muted sans italic. A build with no output draws
no output band. The output box is a region labelled by Output, with
`tabindex="0"` so keyboard readers can focus and scroll it, in the drawings as
in the application. Its outline follows the shared focus rule above and keeps
the box's own `radius.medium`.

**Dialog**. The registered `settings-dialog` frame: a 212px section rail in
`surfaceMuted` beside one pane, at most 960px wide, on a `surface` card with
the 12px radius, a hairline and the deep shadow. The frame is at least
`min(700px, 90dvh)` tall and at most 90dvh, in the catalogue and in the running
dialog alike: a frame that took its height from each pane in turn would move
the pointer's target on every switch, and the minimum yields to the cap on a
short window. Below the breakpoint, where the mobile layer is the
presentation, the frame keeps neither bound. The bar above the pane is at least
52px tall, padded 8px above and below, 24px at the start and 12px at the end,
hairline-bottomed, and holds the pane's `h1` in the 15px `uiTitle` size on
the left with a compact quiet Close on the right. The pane body scrolls,
padded 20px above, 24px at the sides and 32px below, with 24px between
sections; a section's title takes the 13px `ui` size, and a role chip takes
the 6px radius. The rail is padded 16px by 12px, with 16px between its sections, and
its group labels are uppercase mono. Rail rows reuse the section, group label
and 32px navigation row of the record vocabulary, in secondary ink. The
current row takes `signalSoft`, with its label in semibold `signalDeep` and its
glyph in `signalDeep`, and no hairline or shadow, as the current rows of the
catalogue do. Below the breakpoint the rail stacks above the pane. The discard
confirmation renders inside the pane. A question about one row or field is a
modal over the frame instead, drawn with the registered panel, and nothing
opens a third layer. The dialog sits centered over the stage behind the scrim.

**Layer**. The mobile presentation of the same pane: a full-height `surface`
column under a sticky 20px-gutter bar on the same surface with a hairline. The
bar's leading control returns from a pane to the settings index, or to the page
that a Billing route replaced, and closes settings from the index, with the
wordmark trailing. The body stacks the pane's `h1` in the 15px `uiTitle` size
and its content with 20px gutters and 24px between sections.
