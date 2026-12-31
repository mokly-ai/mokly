/**
 * The parts of a preview that a canvas frame holds: the scheme of the shown
 * render, and the lines of a preview that is unavailable, that failed to
 * load, or whose live screen did not start. `PreviewIframe` draws the
 * `<iframe>` element, whose document the host loads and reads; this package
 * never reads it.
 */

import type { Ref } from "react";

import type { DataAttribute } from "../data-attribute/data-attribute.js";
import {
  EmptyAction,
  EmptyLine,
  type EmptyStateAction,
} from "../empty-state/empty-state.js";

/** The scheme of a render. */
export type FrameScheme = "dark" | "light";

/**
 * How a frame whose document failed to load, or whose live screen did not
 * start, tries again: the host's callback, or, in a static depiction, the
 * address of the outcome.
 */
export type FrameRetry = { href: string } | { onClick(): void };

/** Try again on a frame's line, as the host's callback or a link. */
function retryAction(retry: FrameRetry): EmptyStateAction {
  return "href" in retry
    ? { href: retry.href, label: "Try again" }
    : { label: "Try again", onClick: retry.onClick };
}

/** The line of a preview that has no document to show. */
export function FrameUnavailable() {
  return <EmptyLine>This preview is unavailable.</EmptyLine>;
}

/** The line of a frame whose document failed to load, with Try again. */
export function FrameFailure({
  retry,
}: {
  /** Try again: the host's callback, or the address of the outcome. */
  retry?: FrameRetry | undefined;
}) {
  return (
    <p className="mbk-frame-error mbk-reset" role="status">
      This preview could not be loaded.
      {retry ? (
        <>
          {" "}
          <EmptyAction action={retryAction(retry)} />
        </>
      ) : null}
    </p>
  );
}

/**
 * The line of a frame whose live screen did not start, so the frame keeps
 * the page that Mokly rendered, with Try again.
 */
export function FrameLiveFailure({
  retry,
}: {
  /** Try again: the host's callback, or the address of the outcome. */
  retry: FrameRetry;
}) {
  return (
    <p className="mbk-frame-error mbk-reset" role="status">
      This screen could not start. <EmptyAction action={retryAction(retry)} />
    </p>
  );
}

/**
 * The line of a frame whose page an earlier version of Mokly built. Trying
 * again cannot help, so the line names the way on instead.
 */
export function FrameOutdated() {
  return (
    <p className="mbk-frame-error mbk-reset" role="status">
      This preview was built with an older version of Mokly. Update Mokly in the
      project, then publish it again.
    </p>
  );
}

/**
 * The `<iframe>` element of a preview, sandboxed without scripts unless the
 * host passes the sandbox of a frame on a separate origin. The host
 * passes its document as `src` or `srcDoc` and the attributes through which
 * it finds and drives the frame, and it reads the document through `ref`.
 *
 * As a `picture`, the element only shows the page that it holds, over the
 * frame's next page, which loads in a second element after it, until that
 * page paints. The picture takes no input and no focus, assistive technology
 * does not read it, and it carries no title, state or data attribute. The
 * host keeps its `src` and `sandbox`, so the element keeps its page and its
 * scroll position, and it never navigates.
 *
 * As a `standby`, the element loads a page that the frame may show next,
 * under the frame's live page, at the frame's size, so the browser lays it
 * out and paints it. Like a picture, it takes no input and no focus,
 * assistive technology does not read it, and it carries no title, state or
 * data attribute. The host reads it through `ref`. When the host renders the
 * same element without `standby`, at the same place, with the same `src` and
 * `sandbox`, the element becomes the frame's live element with no reload.
 */
export function PreviewIframe({
  busy = false,
  data,
  inert = false,
  picture = false,
  ref,
  sandbox = "allow-same-origin",
  scrollable = true,
  src,
  srcDoc,
  standby = false,
  title,
}: {
  /** Whether the frame's document is loading. */
  busy?: boolean;
  /**
   * The data attributes of the frame, such as `data-mokly-frame-state`, in
   * the order that the frame carries them. An undefined value is left out.
   */
  data?: Readonly<Partial<Record<DataAttribute, string | undefined>>>;
  /**
   * Whether the frame's document takes no input: no press, click, hover,
   * key, wheel, swipe, or move of focus by the reader reaches it. The
   * pointer's input over the frame then reaches what lies under it, such as
   * the canvas.
   */
  inert?: boolean;
  /** Receives the `<iframe>` element. */
  ref?: Ref<HTMLIFrameElement> | undefined;
  /**
   * The sandbox with which the frame enters the page. Only a frame whose
   * document has a separate origin may allow scripts.
   */
  sandbox?:
    | "allow-same-origin"
    | "allow-same-origin allow-scripts"
    | "allow-same-origin allow-scripts allow-forms"
    | undefined;
  /**
   * Whether the reader can scroll the frame. A comparison pane scrolls its
   * frame's document from its own viewport instead.
   */
  scrollable?: boolean;
  /** The address of a live document. */
  src?: string | undefined;
  /** The markup of a captured document. */
  srcDoc?: string | undefined;
} & (
  | { picture?: false; standby?: false; title: string }
  | { picture: true; standby?: false; title?: undefined }
  | { picture?: false; standby: true; title?: undefined }
)) {
  if (picture || standby)
    return (
      <iframe
        aria-hidden="true"
        className={`mbk-frag ${picture ? "mbk-frag-picture" : "mbk-frag-standby"} mbk-reset`}
        inert
        ref={standby ? ref : undefined}
        sandbox={sandbox}
        scrolling={scrollable ? undefined : "no"}
        src={src}
        srcDoc={srcDoc}
        tabIndex={-1}
      />
    );
  return (
    <iframe
      aria-busy={busy ? true : undefined}
      className="mbk-frag mbk-reset"
      {...data}
      inert={inert}
      ref={ref}
      sandbox={sandbox}
      scrolling={scrollable ? undefined : "no"}
      src={src}
      srcDoc={srcDoc}
      title={title}
    />
  );
}
