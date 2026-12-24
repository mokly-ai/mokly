import type { ButtonStateStyleArgs } from "@firna/ui/button";

/**
 * A hovered primary action lifts by one pixel and keeps its fill, so its
 * hover does not rely on colour alone. The lift applies only while a hovering
 * pointer, never a touch, is over the enabled and idle control, and a press
 * sets it back down. A transform moves no layout box, and no transition
 * animates it.
 */
export function primaryHoverLift({
  busy,
  disabled,
  hovered,
  pressed,
}: ButtonStateStyleArgs) {
  return hovered && !disabled && !busy && !pressed
    ? { transform: [{ translateY: -1 }] }
    : null;
}
