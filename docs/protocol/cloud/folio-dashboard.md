# Folio Dashboard

Status: The application does not draw these compositions yet. [Operator visual design screens](../../../plans/operator-section.md#milestone-6g-operator-visual-design-screens) adds them with the operator section's pages.

This page is part of [Folio chrome](./folio-chrome.md). It holds the
compositions of a page that reads many records and counts, today the
[operator section](./operator-section-pages.md): the metric tile, the card,
the stat strip, the list table, the detail header, and the chart rules. Every
value comes from [Design tokens](./design-tokens.md).

## Compositions

**Metric tile**. One headline figure in a `surface` with a hairline,
`radius.medium` and `shadow.small`. From the top: the label in 13px muted ink;
the value in `heading2`, in the proportional figures of the sans face; the
change over a window, such as "+37 in 7 days", in 12px neutral ink with an up
or down glyph that repeats its sign and never replaces it; an optional 12px
muted line; and a [sparkline](#charts) at the foot. A tile with no stored day
draws its value and its line alone. A row of tiles holds four on a wide page,
two below 1100px, and wraps on a phone. While the read runs, the label stays,
and the value, the change and the line draw bars over an empty trend of the
same height.

**Card**. A titled section of a page in the same `surface` frame as the
tile. Its head holds the title in `uiTitle`, an optional 12px muted line
beside it, such as "Last 90 days", and an optional figure or link at its end.
A figure is a value in `paneTitle` with a 12px muted caption beneath it, such
as the newest day of a chart or "Success rate". The title is the page's next
heading level. A table body runs to the card's edges. A card with nothing to
draw says so in one muted line in its body's place. A card's facts are rows of
a muted label at the left and the value at the right edge, at least 40px high,
with a hairline between rows. While the read runs, each value is a bar. Two
cards sit side by side on a wide page and stack below 1100px.

**Stat strip**. Key facts side by side in one `surface` frame: each a 12px
muted label over its value in `uiTitle`, with hairlines between them. It wraps
to two columns on a phone. While the read runs, each label stays and each
value is a bar.

**List table**. A dense table of records. A header row, 36px high, names the
columns in 11px muted ink. Each record row is at least 44px high, or 56px when
it opens a record, with hairlines between rows and no stripes. Numeric columns
are right-aligned. A row that opens a record is one link over its whole frame,
with the ink at 5% on hover, the focus outline inside its frame and a quiet
chevron at its end, as the **Record row** in
[Folio chrome](./folio-chrome.md#compositions) says. The header row is for the
eye: each cell names its column to assistive technology. On a phone, each row
stacks its first cell over the others, and each other cell shows its column's
name beside its value. While the read runs, the table draws one row with a bar
in each cell. A record's first cell holds its mark, its name in semibold and a
muted line beneath it, in mono for an address or a login. A person's mark is a
round initials avatar, and a workspace's mark is a rounded square with its
first letter. A mark is decorative, because the name beside it names the
record.

**Badge**. A plan, a subscription state, a build result or a publication state
is a badge whose word carries its meaning. Its tone only repeats the word:
Team takes the success tone and Free the neutral one, and a result badge adds
a dot.

**Detail header**. The head of a record's page. On a wide page, it starts with
a link back to the list that the record came from. Then the record's large
mark, its name as the page's one `h1` in `heading3`, a muted line beneath it,
its badges, and an optional link at its end, such as the customer in the
Stripe Dashboard. A phone's bar already goes back to the list, so a phone
shows no link back. While the read runs, the name is a bar that holds the
read's name for screen readers.

## Charts

Charts are small inline SVG drawings that need no chart library. Decision:
inline drawings, because a chart library adds a dependency for a few small
charts.

- One series takes the accent, `signal`. Every other mark takes the neutral
  or the muted ink. Text always takes the text roles, never a series colour.
- Colour never carries meaning alone. A label, a value or a glyph says the
  same thing.
- Gridlines are solid hairlines in `border`, at about four round values.
- Each chart has a text alternative: a time chart is one image named by a
  summary of its span, its range and its newest value, and its labels and
  marks are hidden from assistive technology.
- Tables and axes use tabular figures. Tile values use the proportional
  figures of the sans face.
- While the read runs, the gridlines stay, each label is a bar, and the plot
  holds no mark.

A **time chart** has its value labels at the left, a gridline at each, the
plot, and the first, middle and last day beneath it. A count per day starts
its axis at zero and draws one column for each day: at most 24px wide, 2px of
surface between columns, a rounded top, and no column for a day with nothing.
The newest column takes the darker accent. A running total starts its axis at
a round value below its lowest day and draws one 2px line over a 10% wash of
the accent, with the newest day as an 8px dot in a 2px ring of the surface.

A **sparkline** draws a tile's trend as one quiet line in the muted ink,
scaled between its own lowest and highest day, with the newest day as a dot
in the accent. It has no axis or label, because the tile's value and change
carry the numbers, and it is hidden from assistive technology.

**Ranked bars** split one whole into its parts, one row for each part, largest
first: the part's name, a 6px bar on a track of `surfaceMuted` whose length is
the part's share, its count and its share. The emphasised part takes the
accent and every other part the neutral ink. The rows are one list for
assistive technology. On a phone, each row sets its name and figures on one
line and its bar beneath.

Counts group thousands with commas. A storage size is in gigabytes with one
decimal. A share has one decimal below 10% and none above. A change carries
its sign, `+` or `−`.
