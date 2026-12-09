# Element Map Checksum And Digest

This page gives the tag digest, the tag checksum, and the text digest of an
[element map](./mokly-element-map.md).

The tag digest, the tag checksum, and the text digest are 32-bit FNV-1a
hashes: the offset basis is 2166136261 and the prime is 16777619, and each
value is an unsigned 32-bit integer.

- The tag digest of a tag hashes the UTF-8 bytes of the tag.
- The tag checksum starts at the offset basis. For each row in element-number
  order, it extends the hash with the four bytes of the row's tag digest, least
  significant byte first. No separator byte follows. A map without rows has the
  checksum 2166136261.
- The text digest hashes the UTF-8 bytes of the element's own text. The own
  text joins the element's child text nodes in tree order. Each run of ASCII
  whitespace becomes one space, and the leading and trailing spaces go. An
  HTML `noscript` element has no own text. An element without own text has
  the digest of the empty string, 2166136261.

Decision: a short non-cryptographic hash, because the frame probe computes
the tag checksum and has no room for SHA-256, and the frame is not trusted
anyway. The checksum sits beside the count, because a moved element keeps the
count but shifts the numbers. The digest holds no text, and it lets the
[alignment](./mokly-element-references.md#alignment) tell siblings apart.

Decision: the checksum hashes a fixed-width digest of each row's tag, so that
a reader hashes each string of `strings` at most once, and four bytes for each
row. The work of a check then follows the file size and the row count. These
were rejected:

- a hash of the full tag of each row, because one long tag that many rows name
  then costs its length once for each row;
- a cache of hash constants for each tag, because one map can still cost about
  16 seconds;
- a limit on the size of a tag, because it adds a rejection;
- the tag string in each row, because every map then grows.

## Related Docs

- [Element map](./mokly-element-map.md)
- [Element map validity](./mokly-element-map-validity.md)
- [Element references](./mokly-element-references.md)
- [Frame elements](./mokly-frame-elements.md)
