/** Authentication and identity transfer for immediate same-origin documents. */

import { propertyOf } from "../dom_methods.js";
import type { PageNode } from "../page_types.js";

const authenticatedDocument: unique symbol = Symbol("authenticated-document");
const authenticatedDocuments = new WeakSet<PageNode<Document>>();
const mountedResources = new WeakMap<HTMLIFrameElement, string>();

/** A document whose frame and assigned resource identity were authenticated. */
export type AuthenticatedDocument = PageNode<Document> & {
  readonly [authenticatedDocument]: true;
};

/** Mount-scoped document transfer and assigned-resource authentication. */
export interface MountAuthentication {
  /** Last adapter assignment; absence identifies the first mount. */
  readonly previousResource: string | undefined;
  /** The authenticated starting document eligible for ownership transfer. */
  readonly transferredDocument: AuthenticatedDocument | undefined;
  /** Authenticate a candidate without promoting an excluded starting object. */
  authenticateAssignedDocument(
    doc: PageNode<Document> | null | undefined,
    expected: URL,
  ): AuthenticatedDocument | undefined;
}

/** Establish weak frame provenance and authentication rules for one mount. */
export function createMountAuthentication(
  frame: HTMLIFrameElement,
  startingDocument: PageNode<Document> | null | undefined,
  expected: URL,
): MountAuthentication {
  const previousResource = mountedResources.get(frame);
  mountedResources.set(frame, expected.href);
  const transferredDocument = transferAuthenticatedDocument(
    frame,
    startingDocument,
  );
  const excludedDocument =
    previousResource === undefined || transferredDocument
      ? undefined
      : startingDocument;
  return {
    previousResource,
    transferredDocument,
    authenticateAssignedDocument: (doc, expected) =>
      doc === excludedDocument
        ? undefined
        : authenticateAssignedDocument(frame, doc, expected),
  };
}

/** Record one immediate candidate after its assigned resource matches. */
function authenticateAssignedDocument(
  frame: HTMLIFrameElement,
  doc: PageNode<Document> | null | undefined,
  expected: URL,
): AuthenticatedDocument | undefined {
  if (
    !doc ||
    propertyOf(doc, "defaultView")?.frameElement !== frame ||
    !sameFrameResource(propertyOf(doc, "URL"), expected)
  )
    return undefined;
  authenticatedDocuments.add(doc);
  return doc as AuthenticatedDocument;
}

/** Transfer a recorded document only while it remains in its owning frame. */
function transferAuthenticatedDocument(
  frame: HTMLIFrameElement,
  doc: PageNode<Document> | null | undefined,
): AuthenticatedDocument | undefined {
  return doc &&
    propertyOf(doc, "defaultView")?.frameElement === frame &&
    authenticatedDocuments.has(doc)
    ? (doc as AuthenticatedDocument)
    : undefined;
}

/** Compare a loaded document URL with the assigned resource, excluding its hash. */
export function sameFrameResource(documentUrl: string, expected: URL): boolean {
  const actual = new URL(documentUrl);
  return (
    actual.origin === expected.origin &&
    !actual.username &&
    !actual.password &&
    normalizedHtmlPath(actual.pathname) ===
      normalizedHtmlPath(expected.pathname) &&
    actual.search === expected.search
  );
}

/** Check whether the frame's assigned `src` still names the expected resource. */
export function assignedFrameResource(
  frame: HTMLIFrameElement,
  expected: URL,
): boolean {
  const source = frame.getAttribute("src");
  if (!source) return false;
  try {
    return sameFrameResource(
      new URL(source, frame.ownerDocument.baseURI).href,
      expected,
    );
  } catch {
    return false;
  }
}

/** Canonicalize index directories and optional HTML suffixes from static hosts. */
export function normalizedHtmlPath(pathname: string): string {
  return pathname.replace(/\/index\.html$|\/$/, "").replace(/\.html$/, "");
}
