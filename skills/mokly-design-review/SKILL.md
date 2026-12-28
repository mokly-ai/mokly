---
name: mokly-design-review
description: "Use when you are about to say that a Mokly mockup, screen, component, state, or flow is done, when you review a pull request that changes Mokly entries or the components that they render, when the user asks for a design review or a UI check, or when a screen looks wrong on mobile, on desktop, or in dark mode."
---

# Design review

A strict build proves that a mockup renders. It does not prove that the
mockup looks right. Look at the pictures, and read Changes, before you say
that the work is done. Do the same when you review a pull request.

For every command and option, use the `mokly` skill. The guides
`catalogue/browse.md`, `catalogue/changes.md`, and `catalogue/details.md`
describe each control named below.

## Get the pictures

1. Run the check of the `mokly` skill until the strict build passes.
2. When the MCP tools `list_entries` and `render_entry` are available, use
   `render_entry` for each entry and saved state below.
3. Otherwise, run `npx mokly serve`. When you have a browser tool, open the
   catalogue at the URL that Serve prints. Each entry opens at
   `/view/{path}/`.
4. When you cannot see pictures, say so. Do not report the visual check as
   done. Give the user the address of each entry to look at.

A screen opens as Desktop beside Mobile, with the Light row above the Dark
row. Desktop is 1280 × 800 and mobile is 390 × 844. Use Frames in the Browse
tab to show one frame at a time when you need a closer look.

## Choose what to look at

- Each entry that you added or changed.
- Each saved state of those entries. The Variants list of the Browse tab
  names them.
- Each screen that uses a component that you changed. Open the component,
  then each screen under its Affected screens. In Serve and in a static
  build, the link opens the comparison of that screen.
- Each flow that contains a changed screen. Open it on Mobile and on Desktop.

Look at each of these in each viewport and each color scheme.

## Read Changes

Changes compares the working tree with the branch point of `HEAD` and the
Git base of the configuration. Make sure that the base branch exists
locally, for example with `git fetch`. Serve computes Changes in the
background.

1. Choose the Changes filter above the tree. It lists the entries that
   changed or moved.
2. Open each listed entry. Next change, at the bottom of the canvas, opens the
   next one. In the Changes section of the Browse tab, use Side by side, Swipe,
   or Difference to find each difference. The number keys 1 to 5 choose a mode.
   An added or a removed screen, a page, a document and a flow have no compare
   mode. Read the document itself, and follow each changed step of a flow.
3. Read the Frames toggles in the Browse tab. A change can affect one viewport
   or one color scheme only. A dot on a toggle marks a hidden changed frame.
   On a narrow screen, turn on each marked toggle, then choose each frame in
   the frame picker.
4. Confirm that each change is intended. An unexpected change is a regression
   until you find its cause, often a shared component or style.
5. Confirm that each intended change appears. For a component change, look
   at the component and its Affected screens too. A missing change often
   means that the mockup does not use the component that you changed.
6. Confirm that each Removed or Moved entry is intended, and that links and
   flows name the new paths.
7. When the repository uses review-ignore, confirm that no ignored region
   hides the content that the screen is about.

## Review checklist

Check each item in each frame. Fix each fault before you say that the work is
done.

Layout:

- [ ] Nothing scrolls sideways in the mobile frame.
- [ ] Long values wrap, or truncate with the full value reachable.
- [ ] No text is clipped, overlaps, or sits under a fixed bar.
- [ ] Edges line up. Spacing uses the scale of the repository, and equal
      things have equal gaps.
- [ ] Touch targets on mobile are about 44 px or larger.
- [ ] The desktop frame uses its width with purpose. A phone layout does not
      float in empty space.

Hierarchy:

- [ ] Each view has one primary action.
- [ ] The heading tells the user where they are.
- [ ] The most important content comes first, also on mobile.

Color and contrast:

- [ ] Body text has a contrast of at least 4.5:1. Large text, icons, and
      control borders have at least 3:1.
- [ ] The dark frames use dark surfaces throughout. No white panel, invisible
      border, or unreadable logo remains.
- [ ] Color is never the only signal of a status. A label or an icon also
      shows it.

Components:

- [ ] The screens use the components of the repository. Turn on Highlight
      components in the Browse tab. A control that looks like a component
      but has no highlight is copied markup.
- [ ] No one-off color, font size, radius, or shadow replaces a token of the
      repository.
- [ ] A row or a card that opens one place is a link as a whole, with no
      extra "Open" or "View" link.

Copy:

- [ ] Each message leads with the outcome or the action.
- [ ] Each thing is said once. No subtitle repeats its heading.
- [ ] Buttons name their action with a verb, such as "Send invitation".
- [ ] The nouns match the other screens of the product.
- [ ] No internal name, code, enum value, or file format shows.

Tree:

- [ ] Each folder path of a new or moved entry tells the reader where the
      entry is in the product. Read it in Specs and in Components.
- [ ] No folder is named for the source or the repository, such as Shared,
      Common, Library, Design, or Misc.
- [ ] No folder repeats its section, such as a Components folder in the
      Components section, and no wrapper folder adds nothing to the folder
      above it. A section whose top holds only one folder fails this check.
- [ ] No folder holds one subfolder beside many loose entries of the same
      kind.

States and flows:

- [ ] The states of the `mokly-screen-states` skill exist where they apply.
- [ ] Loading keeps the layout. Error keeps the navigation.
- [ ] Each flow passes the questions of the `mokly-user-flows` skill.

## Typical faults of AI-drawn screens

These faults recur in screens that a model draws. Search for each one.

1. **Only the happy path.** Every list is full and every request succeeded.
2. **Perfect data.** Every name is short, every number is round, and every
   row has the same length.
3. **Placeholder people.** Lorem ipsum, "Jane Doe", "Acme Inc", "Item 1".
4. **Numbers that disagree.** A badge says 3, the list shows 5, and the
   total is not the sum of its lines.
5. **The metric wall.** A row of stat cards with arrows and percentages that
   nobody asked for.
6. **Decoration as design.** Gradients, glows, gradient text, and large
   blurred shapes behind content.
7. **Boxes in boxes.** Each section in a card, and cards inside cards.
8. **Badge inflation.** A pill or a chip on every row, so none stands out.
9. **The echo.** A heading, its subtitle, and its button say the same thing.
10. **Marketing voice in product.** "Welcome back!", "Supercharge your
    workflow", or "Manage your invoices with ease" on a working screen.
11. **Many primaries.** Several filled buttons compete in one view.
12. **Invented components.** A hand-made button, input, or table beside the
    one that the repository already has.
13. **Emoji as icons.** Emoji, or icons from mixed sets, in place of the
    icon set of the product.
14. **Desktop squeezed into mobile.** A wide table, side-by-side columns, or
    tiny text in the mobile frame.
15. **Dark mode as an afterthought.** Hard-coded white surfaces, dark text on
    a dark fill, and dividers that vanish.
16. **Code in the copy.** Identifiers, `null`, `undefined`, `NaN`, raw ISO
    timestamps, or enum values in the user interface.
17. **Notes in the frame.** Text such as "Chart goes here" or "TODO" inside
    the rendered screen.
18. **Everything centered.** Centered paragraphs, centered forms, and
    centered tables.
19. **A lonely screen.** A new screen with no navigation, no way in, and no
    way back to the screens around it.

## Report the review

- For each fault, give the entry path, the saved state, the viewport and the
  color scheme, the fault, and the fix.
- In a pull request review, write one comment for each fault, with the
  address of the entry.
- Say which entries you looked at, and which ones you could not look at.
- When Changes could not compute, say why, and say that the comparison was
  not read.
