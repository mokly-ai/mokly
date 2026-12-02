export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** @param {string} filename */
export function hasAppAssetHash(filename) {
  return /[-.][a-f0-9]{16,}\./.test(filename);
}

/**
 * JavaScript, packaged images and CSS load from the app origin. Expo embeds
 * some image assets as data URLs. React Native Web emits required inline
 * layout styles. Inter is the bundled same-origin font. Publication frames,
 * grant exchange, confirmation and read-model requests use isolated catalogue
 * subdomains. The viewer's script-disabled srcdoc documents inherit this
 * policy for their catalogue stylesheets, images, fonts and inline styles.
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
  return [
    "default-src 'self'",
    `frame-src 'self' ${appOrigin} ${apiOrigin} ${catalogueSource}`,
    `connect-src 'self' ${appOrigin} ${apiOrigin} ${catalogueSource}`,
    `img-src 'self' data: ${catalogueSource}`,
    `font-src 'self' ${catalogueSource}`,
    `style-src 'self' 'unsafe-inline' ${catalogueSource}`,
    "frame-ancestors 'none'",
  ].join("; ");
}
