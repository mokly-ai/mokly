/**
 * The validators of the element layers that a version 7 frame sends. The
 * host applies them to each part; the adapter checks the joined list against
 * the mount's usage.
 */

import type { WireLayer, WirePlace } from "./schema.js";
import {
  array,
  boundedInteger,
  elementId,
  MAX_LAYERS,
  rangeId,
} from "./values.js";

/** A string of at most 1,024 code points. One code point takes one or two units. */
const layerText = (value: unknown): value is string =>
  typeof value === "string" &&
  (value.length <= 1024 || (value.length <= 2048 && [...value].length <= 1024));
const nullable = (value: unknown, check: (value: unknown) => boolean) =>
  value === null || check(value);

/** A session id: an integer from 1 to 9,007,199,254,740,991. */
const sessionId = (value: unknown): value is number =>
  elementId(value) && value > 0;

export const validWireLayers = (value: unknown): value is WireLayer[] =>
  array(value, MAX_LAYERS) &&
  value.every(
    (layer) =>
      Array.isArray(layer) &&
      layer.length === 8 &&
      sessionId(layer[0]) &&
      layerText(layer[1]) &&
      layer[1] !== "" &&
      boundedInteger(layer[2], 3) &&
      nullable(layer[3], sessionId) &&
      nullable(layer[4], rangeId) &&
      nullable(layer[5], layerText) &&
      nullable(layer[6], layerText) &&
      boundedInteger(layer[7], 0xffffffff),
  );

export const validWirePlaces = (value: unknown): value is WirePlace[] =>
  array(value, 4096) &&
  value.every(
    (place) =>
      Array.isArray(place) &&
      place.length === 3 &&
      rangeId(place[0]) &&
      nullable(place[1], sessionId) &&
      boundedInteger(place[2], MAX_LAYERS),
  );
