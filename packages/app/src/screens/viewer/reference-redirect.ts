import { useEffect } from "react";

import type { Project } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { replaceAddress } from "../../navigation/address";
import type { AddressRouter } from "../../navigation/address";
import { referencePath } from "../../navigation/paths";
import { referenceResolutionHref } from "../../viewer/carried-query";

import type { ViewerAddressState } from "./address-state";

/**
 * Replace a reference alias, or a publication address, with the address of
 * the resolved publication's reference at its commit. The app never leaves a
 * reader at a publication address.
 *
 * Everything the reader's link named travels — the screen, the settings
 * pane, the viewport and scheme — because a reader who opens a link with a
 * dialog named expects the dialog. Only the reference's own keys and the
 * router-reserved screen key are left behind; the replacement must never
 * turn a query value into navigator state.
 */
export function useReferenceRedirect(
  redirect: { ref: PublicationRef; commit: string } | undefined,
  project: Project,
  router: AddressRouter,
  address: Pick<
    ViewerAddressState,
    "search" | "state" | "defaults" | "corrected"
  >,
): void {
  const { search, state, defaults, corrected } = address;
  useEffect(() => {
    if (!redirect) return;
    const target = referencePath(
      project.workspaceSlug,
      project.slug,
      redirect.ref,
      redirect.commit,
    );
    replaceAddress(
      router,
      referenceResolutionHref(target, search, state, defaults, corrected),
    );
  }, [
    redirect,
    project.workspaceSlug,
    project.slug,
    router,
    state,
    defaults,
    corrected,
    search,
  ]);
}
