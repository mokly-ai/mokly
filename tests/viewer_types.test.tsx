import assert from "node:assert/strict";
import test from "node:test";

import { createElement, type ComponentProps } from "react";

import {
  MoklyViewer,
  serveLiveSource,
  type CatalogueReadModel,
  type MoklyLiveViewerProps,
  type MoklyViewerProps,
  type SourceProps,
  type ViewerLiveTransport,
  type ViewerRead,
  type ViewerTransport,
} from "@mokly/viewer";

const origin = "https://catalogue.example";
const access: Record<ViewerRead["kind"], RequestCredentials> = {
  "element-map": "include",
  comparison: "include",
  "previous-version": "include",
};

const transport: ViewerTransport = async (read) => {
  switch (read.kind) {
    case "element-map":
    case "comparison":
    case "previous-version":
      return fetch(read.url, {
        credentials: access[read.kind],
        signal: read.signal,
      });
    default: {
      const unreachable: never = read.kind;
      throw new Error(String(unreachable));
    }
  }
};

function _publication(
  catalogue: CatalogueReadModel,
  props: MoklyViewerProps,
  derived: ComponentProps<typeof MoklyViewer>,
  source: SourceProps,
  hostRead: (read: {
    url: URL;
    kind: "element-map" | "comparison" | "previous-version";
    signal: AbortSignal;
  }) => Promise<Response>,
) {
  const spread: MoklyViewerProps = {
    ...props,
    index: catalogue,
    baseUrl: origin,
    transport: hostRead,
  };
  return [
    props.detail("guide"),
    derived.detail("guide"),
    source.detail("guide"),
    createElement(MoklyViewer, spread),
  ];
}

function _liveOrPublication(useLive: boolean, publication: MoklyViewerProps) {
  const live = serveLiveSource({ origin });
  const liveTransport: ViewerLiveTransport = ({ url, kind: _kind, ...init }) =>
    fetch(url, init);
  const props: MoklyLiveViewerProps = {
    index: new URL("/mokly-viewer/index.json", origin),
    live,
    transport: liveTransport,
  };
  const either = useLive ? props : publication;
  const invalid: MoklyLiveViewerProps = {
    ...props,
    // @ts-expect-error The viewer reads its own live details.
    detail: publication.detail,
  };
  return [
    <MoklyViewer key="live" {...props} />,
    <MoklyViewer key="either" {...either} />,
    // @ts-expect-error A live source requires a transport for every live kind.
    <MoklyViewer key="wrong-transport" {...props} transport={transport} />,
    invalid,
  ];
}

test("live props and a publication props spread build viewer elements", () => {
  const live = serveLiveSource({ origin });
  const liveTransport: ViewerLiveTransport = ({ url, kind: _kind, ...init }) =>
    fetch(url, init);
  const element = (
    <MoklyViewer
      index={new URL("/mokly-viewer/index.json", origin)}
      live={live}
      transport={liveTransport}
    />
  );
  assert.equal(element.type, MoklyViewer);
  assert.equal(element.props.live, live);
});
