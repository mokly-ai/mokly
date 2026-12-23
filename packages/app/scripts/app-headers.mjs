/** The cache value of a file whose name carries its content hash. */
export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

/**
 * Whether a file name carries a content hash, so its bytes never change.
 * A scale variant such as `icon.{hash}@2x.png` carries the hash of its image,
 * because Metro hashes every scale of one image together.
 *
 * @param {string} filename the base name of the file
 */
export function hasAppAssetHash(filename) {
  return /[-.][a-f0-9]{16,}(?:@\d+(?:\.\d+)?x)?\./.test(filename);
}

/**
 * The Content Security Policy of every app response. The static build writes
 * it into its `_headers` file.
 *
 * JavaScript, packaged images and CSS load from the app origin. Expo embeds
 * some image assets as data URLs, React Native Web emits required inline
 * layout styles, and Inter is the bundled same-origin font. The app and API
 * origins are the baked browser endpoints. Publication frames, grant
 * exchange, confirmation and read-model requests use isolated catalogue
 * subdomains. The viewer renders removed previews and comparison panes as
 * script-disabled srcdoc documents, which inherit this policy: their
 * stylesheets, images and fonts load from the publication's catalogue host,
 * and their generated inline styles need the 'unsafe-inline' the app already
 * allows.
 *
 * @param {string} appOrigin
 * @param {string} apiOrigin
 * @param {string} catalogueBaseDomain
 */
export function appContentSecurityPolicy(
  appOrigin,
  apiOrigin,
  catalogueBaseDomain,
) {
  const catalogueSource = `https://*.${catalogueBaseDomain}`;
  // The live channel opens its WebSocket on the API origin: https maps to wss.
  const apiWebSocketOrigin = apiOrigin.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    `frame-src 'self' ${appOrigin} ${apiOrigin} ${catalogueSource}`,
    `connect-src 'self' ${appOrigin} ${apiOrigin} ${apiWebSocketOrigin} ${catalogueSource}`,
    `img-src 'self' data: ${catalogueSource}`,
    `font-src 'self' ${catalogueSource}`,
    `style-src 'self' 'unsafe-inline' ${catalogueSource}`,
    "frame-ancestors 'none'",
  ].join("; ");
}
