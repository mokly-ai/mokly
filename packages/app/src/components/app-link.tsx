import { useRouter } from "expo-router";
import { useCallback } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";

/**
 * An in-app destination is a real anchor with a real href, so it is readable,
 * focusable and openable in a new tab, and a plain click stays inside the
 * running application instead of reloading it.
 */
export function AppLink({
  href,
  className,
  children,
  current,
  label,
  linkRef,
  onPress,
  option,
  title,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  current?: boolean;
  label?: string;
  linkRef?: RefObject<HTMLAnchorElement | null>;
  /** Takes the destination's place, for a link a guard has to answer first. */
  onPress?: () => void;
  /**
   * The option of a listbox that the link is, with the option's id, whether
   * it is selected and, when more than its own content names it, the ids of
   * the elements that do. The link keeps its address and its presses.
   */
  option?: { id: string; selected: boolean; labelledBy?: string };
  /** The link's tooltip. */
  title?: string;
}) {
  const router = useRouter();
  const press = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
      event.preventDefault();
      if (onPress) {
        onPress();
        return;
      }
      router.push(href);
    },
    [href, router, onPress],
  );
  return (
    <a
      ref={linkRef}
      href={href}
      className={className}
      title={title}
      aria-current={current ? "page" : undefined}
      aria-label={label}
      aria-labelledby={option?.labelledBy}
      role={option && "option"}
      id={option?.id}
      aria-selected={option?.selected}
      onClick={press}
    >
      {children}
    </a>
  );
}
