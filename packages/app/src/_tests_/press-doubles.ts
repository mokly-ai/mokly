import type { Button as PackageButton } from "@firna/ui/button";
import { createElement } from "react";
import type { ComponentProps, ReactNode } from "react";

/**
 * The package's own button heights, which a placeholder of a control's box
 * reads, and which need no stand-in.
 */
export { buttonHeight } from "@firna/ui/button";

/**
 * Stand-ins for the two modules a press passes through that Node cannot run:
 * the package Button, which only a page can press, and Expo Router, which
 * cannot load outside its runtime. A logic test resolves `@firna/ui/button` and
 * `expo-router` to this module, so everything between them — the screen,
 * `Action` and `follow()` — runs as the application wrote it.
 */

/** The glyph the package Button draws before its label. */
type Glyph = ComponentProps<typeof PackageButton>["icon"];

/**
 * One Button the render drew: its label, its glyph, its tone, whether it
 * refuses a press, its test ID and the press it took.
 */
export interface DrawnButton {
  label: string;
  icon?: Glyph;
  tone?: string;
  disabled?: boolean;
  testID?: string;
  onPress?: () => void;
}

/**
 * The buttons, route pushes and replacements, and workspace slot renders
 * since `forget()`.
 */
export const seen = {
  buttons: [] as DrawnButton[],
  pushed: [] as string[],
  replaced: [] as string[],
  slots: 0,
};

/** Start again before the next render. */
export function forget(): void {
  seen.buttons.length = 0;
  seen.pushed.length = 0;
  seen.replaced.length = 0;
  seen.slots = 0;
}

/**
 * The package Button, reduced to the label and glyph it shows and the press it
 * takes.
 */
export function Button(props: {
  children?: ReactNode;
  icon?: Glyph;
  tone?: string;
  disabled?: boolean;
  testID?: string;
  onPress?: () => void;
}): null {
  seen.buttons.push({
    label: String(props.children),
    icon: props.icon,
    tone: props.tone,
    disabled: props.disabled,
    testID: props.testID,
    onPress: props.onPress,
  });
  return null;
}

/** Expo Router's hook, reduced to the operations that screens use. */
export function useRouter(): {
  push: (href: string) => void;
  replace: (href: string) => void;
} {
  return {
    push: (href) => void seen.pushed.push(href),
    replace: (href) => void seen.replaced.push(href),
  };
}

/** A child route the layout permits the router to render. */
export function Slot() {
  seen.slots += 1;
  return createElement("p", null, "Workspace child");
}
