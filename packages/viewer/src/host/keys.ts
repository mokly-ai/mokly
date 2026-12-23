/** A command that the host adds to the embedded viewer's key table. */
export interface ViewerHostKey {
  /** Names the key among the host keys. */
  id: string;
  /** One shell key name, such as `a` or `Shift+b`. */
  key: string;
  /** The command's name in the key sheet. */
  label: string;
  /** The `id` of the host tab that `run` opens, if it opens one. */
  tab?: string;
  /**
   * Whether the key also acts while focus is in a canvas frame. A page's
   * script can report a key that the reader did not press, so set it only
   * for a command that is safe to run without one. Defaults to false.
   */
  frames?: boolean;
  /** Runs the host's command. */
  run: () => void;
}

export interface ViewerKeyProps {
  /** Commands for the viewer's Project group. The viewer leaves out invalid or colliding keys. */
  hostKeys?: readonly ViewerHostKey[];
  /** The host's value for the Single-key shortcuts switch. Defaults to on for the mount. */
  singleKeyShortcuts?: boolean;
  /** Hears each change of the Single-key shortcuts switch in the key sheet. */
  onSingleKeyShortcutsChange?: (on: boolean) => void;
}
