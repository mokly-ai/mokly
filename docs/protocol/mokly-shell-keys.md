# Shell Keys

This continues the [shell design contract](./mokly-shell-design.md#layout). It
fixes the keys of the Browse shell: the key table, where the keys act, how a
keydown matches a key, the text-field rule, the off switch, and the keys of
canvas frames. The [key commands](./mokly-shell-key-commands.md) fix the rule
of each command. The [key sheet](./mokly-shell-key-sheet.md) fixes the sheet
that lists the keys, its button, and the key hints of the controls. The
[host keys](./mokly-viewer-api-host-keys.md) of the viewer API add the keys
of a host.

Decision by Cal on 2026-12-16: each shell has one key table and one key
listener, a key sheet lists every key, canvas frames forward the keys that
the shell asks for, and a host adds its keys through the viewer API. A key
on each control was rejected, because it gives no full list of the keys, and
its keys fail while focus is in a frame. The same table serves standalone
catalogues and opens the command palette in Mokly Cloud.

## Key Table

Each command has a label, its keys, and the group of the key sheet that lists
it. The Acts column gives where the command acts. The
[key commands](./mokly-shell-key-commands.md) give the full rule of each
command.

| Group     | Command                                          | Keys              | Acts                                          |
| --------- | ------------------------------------------------ | ----------------- | --------------------------------------------- |
| General   | Search                                           | ⌘K or Ctrl+K, `/` | Every shell                                   |
| General   | Keyboard shortcuts                               | `?`, Ctrl+Shift+? | Every shell                                   |
| General   | Next pane, Previous pane                         | F6, Shift+F6      | Every shell                                   |
| General   | Appearance                                       | `t`               | The standalone shell                          |
| Canvas    | Zoom in, Zoom out                                | `+` or `=`, `-`   | While the canvas holds a section              |
| Canvas    | Zoom to 100%                                     | Shift+0           | While the canvas holds a section              |
| Canvas    | Fit                                              | Shift+1           | While the canvas holds a section              |
| Canvas    | Zoom to selection                                | Shift+2           | While a frame, instance or element is chosen  |
| Canvas    | Hold and drag to pan                             | Space             | While the pointer is over the canvas          |
| Canvas    | Select parent or deselect                        | Escape            | Every tab                                     |
| Canvas    | Select first child                               | Enter             | Inspect                                       |
| Frames    | Mobile frames, Desktop frames                    | `m`, `d`          | While the Frames filter offers the toggle     |
| Frames    | Light and dark                                   | `l`               | While the entry has a dark view               |
| Frames    | Highlight components                             | `h`               | The Browse tab                                |
| Panel     | Browse, Inspect, Changes                         | `b`, `i`, `g`     | While the right panel offers the tab          |
| Catalogue | Next entry, Previous entry                       | `n`, Shift+N      | Every tab except Changes                      |
| Catalogue | All or Changes                                   | Shift+C           | While the catalogue offers the Changes filter |
| Changes   | Current to Swipe                                 | `1` to `5`        | The Changes tab                               |
| Changes   | Next change, Previous change                     | `n`, Shift+N      | The Changes tab                               |
| Changes   | Scroll together                                  | `s`               | The Changes tab, in a mode other than Current |
| Changes   | Refresh comparison                               | `r`               | The Changes tab, in a mode other than Current |
| Project   | Each [host key](./mokly-viewer-api-host-keys.md) | Its key           | An embedded viewer under the host key's rules |

Decision by Cal on 2026-12-18: this key list. It follows Figma and Paper
where their keys overlap: zoom, frame stepping, selection, and the key sheet.
A key that hides the panels and a key that copies the entry path are not part
of it.

Decision by Cal on 2026-12-24: `g` opens Changes, so that `c` is free for the
comments of a host, as in Figma. `o` and Shift+M for comments, which leave `c`
on Changes, were rejected.

At most one command acts for one keydown. Two commands that share a key act
in places that never overlap, such as `n` on the Changes tab and on the other
tabs.

## Scope

- A standalone shell takes the keys of its whole document.
- An embedded viewer takes only the keys of its root and of its canvas
  frames. The host page keeps every other key. Decision: the scope of an
  embedded viewer is its root and its frames, not the host's document,
  because the host page owns its own keys.
- A command acts only in its place and under its rule. Otherwise its key runs
  nothing.
- A key that runs a command cancels its default action. Escape keeps its
  default action. A key that runs no command keeps its default action and
  its propagation.
- A repeated keydown of a held key runs Zoom in, Zoom out, Next entry,
  Previous entry, Next change and Previous change again. It runs no other
  command, so a held key does not turn a switch on and off. A repeated
  keydown of a held Space keeps the pan and cancels its default action, so
  the page does not scroll during the pan.
- No key acts during the composition of an input method, or after another
  listener cancelled the keydown.
- While the [key sheet](./mokly-shell-key-sheet.md#key-sheet) is open, only
  its own keys act.

## Key Names

The key table, the key list of a canvas frame, and a host key name each key
in one form, the key name. A key name is the modifiers, each followed by `+`,
in the order `Mod`, `Ctrl` and `Shift`, then one key.

- `Mod` is ⌘ or Ctrl, but not both. `Ctrl` is the Control key without ⌘. A
  name holds `Mod` or `Ctrl`, not both.
- The key is a Latin letter from `a` to `z` in lower case, a digit from `0`
  to `9`, one of `/`, `?`, `+`, `=` and `-`, or one of the named keys
  `Escape`, `Enter`, `Space` and `F6`.
- For example: `n`, `Shift+n`, `Mod+k`, `Ctrl+Shift+?`, `Shift+0` and
  `Shift+F6`.

The key sheet and the key hints show a key name as key caps, as the
[key sheet](./mokly-shell-key-sheet.md#key-caps) gives. Two names that match
the same keydowns, such as `?` and `Shift+?`, name one key.

## Key Matching

A keydown matches a key name under these rules:

- A letter matches the typed `key` in either case. It matches the physical
  `code` only if the typed value consists entirely of letters or combining
  marks and contains no Latin-script character. Punctuation keeps its typed
  value. The same rule applies with or without a modifier.
- A key name with Shift and a digit matches the `code` of the digit, such
  as `Digit0`, because Shift types another character on most layouts. This rule comes
  first, so Shift+0 zooms to 100% on a layout that types `=` with it, and
  Shift+1 never selects a compare mode. Where Zoom to selection does not
  act, such as on the Changes tab, Shift+2 goes on to match the digit that
  the `key` names, so a layout that types digits with Shift keeps compare
  mode 2.
- A digit key name without Shift matches the digit that the `key` names,
  also from the number pad. Compare mode digits match the typed digit with
  or without Shift, after the Shift+digit commands above.
- `/`, `?`, `+`, `=`, `-` and the named keys match the `key`. Space matches
  the `key` `" "`.
- Shift is part of the key for a letter, a digit other than a compare mode
  digit, Enter, Space and F6. So `n` and Shift+N are two keys. Shift does not
  change `/`, `?`, `+`, `=`, `-` or Escape, because some layouts type these
  characters with Shift.
- A keydown with Alt held matches no key name. A keydown with ⌘ or Ctrl held
  matches only a name that holds `Mod` or `Ctrl`, and such a name matches
  only while its modifier is held.

## Text Fields

Focus is in a text field when the keydown starts on one of these:

- an `input` whose type types text: every type except `button`, `checkbox`,
  `color`, `file`, `hidden`, `image`, `radio`, `range`, `reset` and `submit`,
- a `textarea` or a `select`,
- an element whose `isContentEditable` is true.

An open shadow root exposes the control where the keydown starts. A closed
shadow root exposes only its host.

No key acts while focus is in a text field, except ⌘K, Ctrl+K, F6, Shift+F6
and Ctrl+Shift+?, which act also in a text field of the shell. Decision: these
keys act in a text field, because they type no text, so the field loses
nothing. So Escape acts on a checkbox and on a radio button. Enter and Space also do not act while focus is on a control
that they press, such as a button, a link, a tab, a switch, or a row of a
tree, so that control keeps them. Every key of the shell uses this one rule.

## Off Switch

Decision by Cal on 2026-12-18: the shell has single-character keys, with an
off switch in the key sheet that the browser remembers. This meets WCAG 2.1.4,
Character Key Shortcuts. Single keys only while focus is in the shell, and
keys with a modifier only, were rejected.

- The switch is `Single-key shortcuts` in the
  [key sheet](./mokly-shell-key-sheet.md#key-sheet). It is on by default.
  A standalone shell remembers the reader's choice in the browser for the
  shell's origin, also after a reload. An embedded viewer uses no storage,
  as its [shell state](./mokly-viewer-shell-state.md) says. Its host gives
  the switch's value and hears each change through the
  [viewer API](./mokly-viewer-api-host-keys.md), and the host keeps it.
  Without a value from the host, the switch starts on and lasts for the
  mount.
- While the switch is off, no single-character key acts. A single-character
  key is a key name without `Mod` or `Ctrl` whose key types a character: the
  letters, the digits, `/`, `?`, `+`, `=` and `-`, with or without Shift.
  The [host keys](./mokly-viewer-api-host-keys.md) follow the same rule.
- Escape, Enter, Space, F6, Shift+F6, ⌘K, Ctrl+K and Ctrl+Shift+? keep
  acting, because they type no character. So Ctrl+Shift+? still opens the
  sheet.
- While the switch is off, the sheet dims each single-character key, and the
  [compare mode](./mokly-changes-controls.md#changes-tab) tiles dim their
  digits.
- While the switch is off, each key hint names only the keys that act, and
  it dims a key that does not act.

## Canvas Frames

A canvas frame forwards matching keydowns under the
[canvas input rules](./mokly-frame-canvas-input.md#keys). The shell routes
the report under the same key rules as a keydown in the shell. It uses only
names from the newest key list.

- The list holds each key of the table, and each host key that the host
  [marks for frames](./mokly-viewer-api-host-keys.md#keys-from-a-canvas-frame),
  that can act while the off switch has its current state, except Space and
  Enter. A host key with a `tab` is in the list only while the right panel
  [offers that tab](./mokly-viewer-api-host-keys.md#rules). Decision:
  Space and Enter stay with the page, because a page presses its own buttons
  and links with them, and the shell cannot hear the release of a Space held
  in a frame.
- A report with the repeat flag runs the commands that a repeated keydown runs
  in the shell. The [canvas input rules](./mokly-frame-canvas-input.md#keys)
  give its default action.
- A report acts only while keyboard focus is in its frame. A frame does not
  count while another window has keyboard focus, although it stays the active
  element of its page. The shell ignores every other report, because a script
  in the page can send one at any time.
- So while the switch is off, the page of a frame keeps its single-character
  keys.
- A page of an earlier Mokly release forwards only the six key values of
  its release, under the
  [earlier probe rules](./mokly-frame-probe-wire-earlier.md#earlier-keys).
  The new keys do not act while focus is in such a frame.

## Related Docs

- [Shell key commands](./mokly-shell-key-commands.md)
- [Shell key sheet](./mokly-shell-key-sheet.md)
- [Viewer host keys](./mokly-viewer-api-host-keys.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Shell top bar design](./mokly-shell-design-top-bar.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Changes screen controls](./mokly-changes-controls.md)
