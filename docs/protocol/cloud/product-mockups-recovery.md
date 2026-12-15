# Product Mockups: Recovery

This inventory is part of [Product mockups](./product-mockups.md).
Its paths match the current source and generated catalogue.

## Recovery

The Recovery folder sits at Product's top level. Its screen modules live under
`src/screens/product/recovery/`, and its entry is
`src/entries/product/recovery/not-found.mockup.tsx`.
`product/recovery/not-found` is the app-owned screen for an unmatched product path. Its
mobile and desktop views say the page could not be found and offer exactly
one action, **Open dashboard**, to `/dashboard`. They show no raw URL, framework
copy, sitemap link, viewer chrome, product data or invented fixture value. The
route performs no data read, so its Empty, Loading and Error variants repeat the
canonical screen with that reason recorded in the situations declaration.
