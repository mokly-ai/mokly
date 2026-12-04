# Element map reader cases

Status: No viewer test reads this corpus yet. [Milestone 7 of the element inspection plan](../../../../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the viewer's map reader and its tests.

This corpus supplies the same element maps to the Rust reader and the
viewer's reader tests. It covers the rules in
[Valid Maps](../../../../../docs/protocol/mokly-element-map-validity.md#rules).

Each entry in `cases.json` has a `name`, a `rule`, and one input field.
The `text` field holds the exact JSON text. The `base64` field holds the
exact file bytes as base64. A broken map has one rule name. A map marked
`valid` must pass.
Use an unsupported `schemaVersion` in a case for a rule that the reader
checks before the version gate.

| Rule        | Check                                                                      |
| ----------- | -------------------------------------------------------------------------- |
| `version`   | Supported schema version                                                   |
| `size`      | File size in UTF-8 bytes                                                   |
| `shape`     | Field types and tuple lengths                                              |
| `rows`      | Row limit                                                                  |
| `count`     | Count equals the number of rows                                            |
| `checksum`  | Tag checksum equals the checksum of rows                                   |
| `reference` | String and region indexes                                                  |
| `parent`    | Parent comes before its child, and its subtree has not ended               |
| `region`    | Root at index 0 with a null key. Lowercase 64-hex instance and slot keys.  |
| `owner`     | A child has an owner at or after its parent's owner, if the parent has one |
| `place`     | Parent and child position bounds, and no owned elements                    |
| `path`      | Repository-relative source paths                                           |

If a case has an `expansion`, replace the single `@repeat@` marker in
`text` with `expansion.text` repeated `expansion.times` times. The file
size cases expand an ignored string. The row limit cases expand a row
with its leading comma. Encode the result as UTF-8 before the read.

The cases cover decimal, exponent, and negative zero spellings of integers.
They also cover the portable integer range of 0 to 9,007,199,254,740,991.
A valid case can have an `expectedNumbers` object. Each key is a JSON
Pointer into the decoded map, and each value is the expected integer at
that location. Every reader compares these values with numeric equality,
so `-0` equals `0`.

Other cases cover repeated object keys, lone surrogates, a leading byte
order mark, and invalid UTF-8. Every reader gives the recorded result for
each case.

The files in `core/` hold the exact bytes that the render graph writes.
The `.json.txt` suffix lets the files keep their original format.

| File                                 | Mobile light view                         |
| ------------------------------------ | ----------------------------------------- |
| `catalogue-home.json.txt`            | Catalogue fixture home screen             |
| `catalogue-button-disabled.json.txt` | Catalogue fixture disabled button variant |
| `svg-noscript-template.json.txt`     | Foreign content screen in the graph test  |

The `mokly-model` test `shared_corpus_enforces_each_element_map_rule` reads
the cases and the core files. The `mokly-graph` test
`core_maps_match_shared_reader_corpus` compares each core file with a fresh
render. The viewer's reader tests also read the cases and the core files.
