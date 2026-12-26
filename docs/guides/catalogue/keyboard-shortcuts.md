---
title: "Keyboard shortcuts"
description: "Move through the catalogue, the canvas and Changes from the keyboard, and turn single-key shortcuts off."
section: "catalogue"
order: 5
---

## See every key

Press `?` to open the key sheet. It lists every key of the catalogue that you
have open, in groups, and holds the Single-key shortcuts switch. Ctrl+Shift+?
opens it too, also while you type in a text field and while single-key
shortcuts are off.

The Keyboard shortcuts button, at the right of the zoom pill, also opens the
sheet. On a fixed Markdown document, the button sits at the bottom centre.
In a narrow window, the button is the last item of the dock. A device
whose main pointer is a touch screen, such as a phone, has no button.

Escape or Close closes the sheet, and focus returns to where it was. While the
sheet is open, no other key acts. The sheet shows the keys of your platform:
⌘, ⌃ and ⇧ on a Mac, Ctrl and Shift elsewhere. On a Mac, Ctrl+Shift+? uses the
Control key, ⌃, not ⌘.

## The keys

Each key acts only in the place that its row gives. Elsewhere, the key keeps
its normal action in the browser.

### General

| Keys              | Command                                                               | Where                                           |
| ----------------- | --------------------------------------------------------------------- | ----------------------------------------------- |
| ⌘K or Ctrl+K, `/` | Search                                                                | Everywhere                                      |
| `?`, Ctrl+Shift+? | Open the key sheet                                                    | Everywhere                                      |
| F6, Shift+F6      | Move focus to the next or the previous pane: catalogue, canvas, panel | Everywhere                                      |
| `t`               | Step the appearance: Auto, Light, Dark                                | A catalogue that `mokly serve` or a build shows |

In Mokly Cloud, Search opens All in the command palette. In a standalone
catalogue, Search opens the search row and focuses its field. In the compact
layout, it also opens the catalogue sheet.

### Canvas

Zoom and pan shortcuts apply to a canvas that can move. A fixed Markdown
document keeps its position and scrolls with the wheel.

| Keys            | Command                                                                  | Where                                |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------ |
| `+` or `=`, `-` | Zoom in, zoom out                                                        | While the canvas shows an entry      |
| Shift+0         | Zoom to 100%                                                             | While the canvas shows an entry      |
| Shift+1         | Fit                                                                      | While the canvas shows an entry      |
| Shift+2         | Zoom to the selected frame, component or element                         | While something is selected          |
| Space           | Hold and drag to pan, also over a frame                                  | While the pointer is over the canvas |
| Escape          | Turn off Highlight components, select the parent, or clear the selection | Every tab                            |
| Enter           | Select the first child of the selection                                  | Inspect                              |

### Frames

| Keys     | Command                                                | Where                           |
| -------- | ------------------------------------------------------ | ------------------------------- |
| `m`, `d` | Show or hide the Mobile or the Desktop frames          | While Frames offers the toggle  |
| `l`      | Step between Light and Dark, Light only, and Dark only | While the entry has a dark view |
| `h`      | Turn Highlight components on or off                    | The Browse tab                  |

### Panel

| Keys          | Command                                 | Where                                |
| ------------- | --------------------------------------- | ------------------------------------ |
| `b`, `i`, `g` | Open the Browse tab, Inspect or Changes | While the right panel offers the tab |

### Catalogue

| Keys         | Command                                         | Where                              |
| ------------ | ----------------------------------------------- | ---------------------------------- |
| `n`, Shift+N | Open the next or the previous entry of the tree | Every tab except Changes           |
| Shift+C      | Switch the tree between All and Changes         | While the catalogue offers Changes |

### Changes

| Keys         | Command                                                    | Where                                         |
| ------------ | ---------------------------------------------------------- | --------------------------------------------- |
| `1` to `5`   | Choose Current, Side by side, Overlay, Difference or Swipe | The Changes tab                               |
| `n`, Shift+N | Open the next or the previous change                       | The Changes tab                               |
| `s`          | Turn Scroll together on or off                             | The Changes tab, in a mode other than Current |
| `r`          | Refresh the comparison                                     | The Changes tab, while Refresh shows          |

### Project

In Mokly Cloud, the key sheet adds a Project group:

| Keys    | Command                              | Where                                         |
| ------- | ------------------------------------ | --------------------------------------------- |
| `c`     | Open the Comments tab                | While the right panel offers the Comments tab |
| `a`     | Open the Agent tab                   | While the right panel offers the Agent tab    |
| Shift+B | Open Branches in the command palette | While the publication pill names a reference  |
| Shift+P | Open Projects                        | While you are signed in                       |
| Shift+H | Open History in the command palette  | Everywhere                                    |

An application that embeds the Mokly viewer can add its own keys to this
group. Its keys never replace a key of the catalogue. While focus is in a frame
on the canvas, a key of the application acts only when the application allows
it there.

## Where keys act

The keys act anywhere in the catalogue, and also while focus is in a frame on
the canvas. In an application that embeds the viewer, such as Mokly Cloud, the
keys act only while focus is in the viewer, so the rest of the page keeps its
own keys.

- While you type in a text field of the catalogue, such as search, only ⌘K or
  Ctrl+K, F6, Shift+F6 and Ctrl+Shift+? act.
- While you type in a text field of a frame's page, no key of the catalogue
  acts.
- In a frame, Space and Enter stay with the page, so its buttons and links
  keep them.
- On a button, a link, a tab, a switch or a row of a tree, Enter and Space
  press that control.

Hold `+`, `=`, `-`, `n` or Shift+N to repeat the command. Other
shortcuts act once per press in the viewer and in a frame with the
current probe.

A frame in a version 9 or earlier session passes on only Search, Escape and
the zoom keys. The viewer treats each report as a separate key press, so
holding Escape can act more than once. See
[Update the frame probe](/docs/start/upgrade/#update-the-frame-probe) for the
update steps for your host.

## Turn off single-key shortcuts

Most keys are one character, such as `n` or `/`. If they get in your way, for
example with speech input, turn off Single-key shortcuts in the key sheet.

- The switch turns off shortcuts that type a character, with or without
  Shift. These include the letters, digits, `/`, `?`, `+`, `=` and `-`.
  The sheet dims these keys, and the compare mode tiles dim their digits.
- Escape, Enter, Space, F6, Shift+F6, ⌘K or Ctrl+K, and Ctrl+Shift+? keep
  working. So Ctrl+Shift+? still opens the sheet, where you can turn the
  switch on again.
- A tooltip shows the first shortcut that still acts. If all its shortcuts
  are off, the tooltip dims the first key. The viewer exposes only active
  shortcuts to assistive technology.
- The page of a frame keeps its own single-character keys. In a frame that
  uses a version 9 or earlier session, `/` still runs Search.

The switch is on by default. A catalogue that `mokly serve` or a static build
shows remembers your choice in the browser, also after a reload. Mokly Cloud
keeps your choice on your device, for every catalogue. Another application
that embeds the viewer decides where it keeps your choice.

## Key tooltips

Point at a control with a mouse, a trackpad or a pen, or move to it with Tab,
to see a tooltip with its name and its key. These controls have one:

- the Browse, Inspect and Changes tabs,
- Zoom out, the zoom level, Zoom in and Fit, and the Keyboard shortcuts
  button,
- the Mobile and Desktop toggles and Highlight components in Frames,
- the Search toggle and the All and Changes filter of the catalogue,
- Scroll together, Refresh, Previous change and Next change in the Changes
  tab,
- in Mokly Cloud, the Agent tab.

You can move the pointer onto a tooltip to read it. Press Escape to hide it.

The zoom level is a button too: click it to zoom to 100%. In a wide window,
the search field shows ⌘K or Ctrl K when those keys focus it. The compare
mode tiles show their digits.
