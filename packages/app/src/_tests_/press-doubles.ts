import type { Button as PackageButton } from "@firna/ui/button";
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

/** Every Button drawn and every route taken since the last `forget()`. */
export const seen = {
  buttons: [] as DrawnButton[],
  pushed: [] as string[],
  replaced: [] as string[],
};

/** Start again before the next render. */
export function forget(): void {
  seen.buttons.length = 0;
  seen.pushed.length = 0;
  seen.replaced.length = 0;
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

/** The page that a layout route's `Slot` draws. */
export const routed: { page: ReactNode } = { page: null };

/** Expo Router's `Slot`, which draws the page that the test routes to. */
export function Slot(): ReactNode {
  return routed.page;
}

/** The params of the project's address, for its layout route. */
export function useLocalSearchParams() {
  return { workspace: "acme", project: "catalogue" };
}

/** The params of the address, for what stands beside the page. */
export const useGlobalSearchParams = useLocalSearchParams;

const router = {
  push: (href: string) => void seen.pushed.push(href),
  replace: (href: string) => void seen.replaced.push(href),
};

/** Expo Router's hook, reduced to the two operations that change the route. */
export function useRouter(): typeof router {
  return router;
}
