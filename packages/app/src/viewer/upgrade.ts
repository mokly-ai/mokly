import type { Project } from "../api/types";
import type { CheckoutStart } from "../components/checkout-upgrade";

/**
 * The Checkout that an owner's Upgrade starts from a viewer page: for the
 * project's workspace, returning to the page, which the project's name names,
 * as the viewer names its page wherever it opens settings over it.
 */
export function viewerCheckout(project: Project): CheckoutStart {
  return {
    workspace: { id: project.workspaceId, slug: project.workspaceSlug },
    title: project.name,
  };
}
