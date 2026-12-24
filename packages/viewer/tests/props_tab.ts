import { fireEvent, within } from "@testing-library/react";

/**
 * Show the Props tab of Inspect's Selection section, which stands off while
 * nothing with props is selected.
 */
export function openPropsTab(container: HTMLElement): void {
  fireEvent.click(within(container).getByRole("tab", { name: "Props" }));
}
