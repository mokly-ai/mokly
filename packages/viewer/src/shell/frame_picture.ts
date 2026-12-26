/**
 * The picture of a canvas frame's earlier page, under the
 * [loading rule](../../../../docs/protocol/mokly-shell-device-chrome.md#canvas-frames).
 * At a switch between two screens, the frame's new page loads in a new
 * element, and the element of the old page stays over it as a picture, at
 * the same place in the document, because an element that moves reloads. The
 * picture goes when the new page is ready and two animation frames later,
 * by which time the new page has painted, and at once when the new page
 * fails or the canvas leaves the frame out. A frame holds at most two
 * elements: at a second switch before the new page paints, the page that
 * still loads goes, and the last painted page stays the picture. A new
 * element for the same page, such as at a new document key of the
 * destination, keeps the picture, because the reader still waits for that
 * page. A load of the shown page in a new element, with no switch, keeps
 * none. A new element that took a standby whose page has painted keeps none
 * either: its page shows at once.
 */

import { useEffect, useState } from "react";

import type { FrameOpening } from "@mokly/frame";

import type { ShellFrameStatus } from "./frame_session_usage.js";

/** The element of an earlier page, which shows only its picture. */
export interface FramePicture {
  generation: number;
  /** The sandbox of the element, which a frame on another origin opens. */
  sandbox: FrameOpening["sandbox"] | undefined;
  src: string | undefined;
}

/** What a frame's picture is decided from. */
export interface FramePictureInput {
  /** Whether the canvas leaves the frame out. */
  away: boolean;
  /** Advances when a new element replaces the frame's element. */
  generation: number;
  /** The screen whose page the frame loads, which a switch changes. */
  page: string | undefined;
  /**
   * Whether the new element took a standby whose page has painted, so the
   * old page goes at once at the switch, with no picture.
   */
  painted?: boolean | undefined;
  sandbox: FramePicture["sandbox"];
  /** The `src` of the frame's element, which its picture keeps. */
  src: string | undefined;
  status: ShellFrameStatus;
}

interface PictureState {
  /** The frame's element of the last render. */
  live: FramePicture & { page: string | undefined };
  /** Whether the live element's page is ready and has painted. */
  painted: boolean;
  picture: FramePicture | undefined;
}

function nextState(
  state: PictureState,
  input: FramePictureInput,
): PictureState {
  const { live } = state;
  const current = {
    generation: input.generation,
    page: input.page,
    sandbox: input.sandbox,
    src: input.src,
  };
  if (live.generation !== input.generation) {
    const switched =
      live.page !== undefined &&
      input.page !== undefined &&
      live.page !== input.page;
    const samePage = live.page !== undefined && live.page === input.page;
    const picture = switched
      ? state.painted
        ? { generation: live.generation, sandbox: live.sandbox, src: live.src }
        : state.picture
      : samePage
        ? state.picture
        : undefined;
    return {
      live: current,
      painted: false,
      picture: input.away || input.painted ? undefined : picture,
    };
  }
  if (input.away && state.picture) return { ...state, picture: undefined };
  if (
    live.src !== input.src ||
    live.sandbox !== input.sandbox ||
    live.page !== input.page
  )
    return { ...state, live: current };
  return state;
}

/** The picture of the frame's earlier page, while one lies over the frame. */
export function useFramePicture(
  input: FramePictureInput,
): FramePicture | undefined {
  const [state, setState] = useState<PictureState>(() => ({
    live: {
      generation: input.generation,
      page: input.page,
      sandbox: input.sandbox,
      src: input.src,
    },
    painted: false,
    picture: undefined,
  }));
  const next = nextState(state, input);
  if (next !== state) setState(next);
  const { generation, status } = input;
  useEffect(() => {
    if (status === "loading") {
      setState((kept) => (kept.painted ? { ...kept, painted: false } : kept));
      return;
    }
    if (status !== "ready") {
      setState((kept) =>
        kept.picture || kept.painted
          ? { ...kept, painted: false, picture: undefined }
          : kept,
      );
      return;
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() =>
        setState((kept) =>
          kept.live.generation === generation
            ? { ...kept, painted: true, picture: undefined }
            : kept,
        ),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [generation, status]);
  return next.picture;
}
