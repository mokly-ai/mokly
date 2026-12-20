# Viewer Host Keys

Status: The keyboard shortcuts change (branch `calummoore/key-commands-shortcuts-anal`) adds frame forwarding in Milestone 4 and the cloud app's host keys and switch storage in Milestone 9.

This continues the [embeddable viewer API](./mokly-viewer-api.md). It
defines `hostKeys`, the host's own keys, which act under the
[shell keys](./mokly-shell-keys.md) rules.

```ts
interface ViewerHostKey {
  /** Names the key among the host keys. */
  id: string;
  /** One key name, such as `a` or `Shift+b`. */
  key: string;
  /** The command's name in the key sheet. */
  label: string;
  /** The `id` of the host tab that `run` opens, if it opens one. */
  tab?: string;
  /** Runs the host's command. */
  run: () => void;
}
```

`hostKeys` of the [viewer props](./mokly-viewer-api.md) holds a list of
`ViewerHostKey`. Without it, or with an empty list, the viewer has no host
key.

## Rules

- `key` is a [key name](./mokly-shell-keys.md#key-names).
- The viewer calls `run` when the reader presses `key`, under the
  [scope](./mokly-shell-keys.md#scope), the
  [key matching](./mokly-shell-keys.md#key-matching), the
  [text-field rule](./mokly-shell-keys.md#text-fields) and the
  [off switch](./mokly-shell-keys.md#off-switch) of the shell keys. So a host
  key acts while focus is in the viewer's root or in one of its canvas frames.
  The off switch turns off a single-character host key.
- A canvas frame forwards each host key that can act, as it forwards the keys
  of the shell, under the [canvas frames](./mokly-shell-keys.md#canvas-frames)
  rules.
- A key that runs a host key cancels its default action.
- The [key sheet](./mokly-shell-key-sheet.md#key-sheet) lists the host keys in
  the Project group, after the groups of the shell, in the list's order, each
  with its `label`.
- `tab` names the [host tab](./mokly-viewer-api.md#host-tab) that `run`
  opens. The shell then names the key in that tab's
  [key hint](./mokly-shell-key-sheet.md#key-hints) and in its
  `aria-keyshortcuts`. The viewer does not open the tab itself: `run` does,
  so a host that controls `panelTab` keeps that control. A `tab` that names
  no host tab of the list adds no hint, and the key still acts.
- The viewer reads the newest list at each keydown, so a change of the list
  takes effect at once.

## Collisions

A host key never replaces a key of the shell.

- A host key whose `key` names a key of the embedded shell's
  [key table](./mokly-shell-keys.md#key-table) is left out, wherever that
  key acts. The keys of the standalone shell alone, such as `t`, are free for
  a host.
- A host key whose `id` or `key` is the `id` or the `key` of an earlier host
  key is left out. A host key whose `key` is no key name is left out too.
- The viewer refuses no list. In a development build, it writes one browser
  console warning for each host key that it leaves out, with the key's `id`
  and the reason:
  `Mokly viewer: the host key "{id}" is left out, because {reason}.`

Decision: a colliding host key is left out with a warning in development,
not refused and not given precedence, so a host's mistake never stops the
viewer, and the reader's keys are the same in every host.

## Single-Key Switch

The viewer props also carry the
[off switch](./mokly-shell-keys.md#off-switch) of an embedded viewer:

```ts
/** The switch's value, which the host keeps. */
singleKeyShortcuts?: boolean;
/** Hears each change of the switch in the key sheet. */
onSingleKeyShortcutsChange?: (on: boolean) => void;
```

- With `singleKeyShortcuts`, the switch shows and applies the host's value.
  A change in the key sheet calls `onSingleKeyShortcutsChange`, and the
  switch shows the new value until the host gives the next one.
- Without `singleKeyShortcuts`, the switch starts on and lasts for the mount.
- Decision: the host keeps the switch, because an embedded viewer uses no
  storage, and the host knows where the reader's preferences live.

## Related Docs

- [Embeddable viewer API](./mokly-viewer-api.md)
- [Shell keys](./mokly-shell-keys.md)
- [Shell key sheet](./mokly-shell-key-sheet.md)
