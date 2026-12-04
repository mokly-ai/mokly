# Element map reader cases

Status: No viewer test reads this corpus yet. [Milestone 7 of the element inspection plan](../../../../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the viewer's map reader and its tests.

This corpus supplies the same element maps to the Rust reader and the
viewer's reader tests. It covers the rules in
[Valid Maps](../../../../../docs/protocol/mokly-element-map.md#valid-maps).

Each entry in `cases.json` has a `name`, a `rule`, and the exact JSON text
in `text`. A broken map has one rule name. A map marked `valid` must pass.

| Rule        | Check                                                        |
| ----------- | ------------------------------------------------------------ |
| `version`   | Supported schema version                                     |
| `size`      | File size in UTF-8 bytes                                     |
| `shape`     | Field types and tuple lengths                                |
| `rows`      | Row limit                                                    |
| `count`     | Count equals the number of rows                              |
| `checksum`  | Tag checksum equals the checksum of rows                     |
| `reference` | String and region indexes                                    |
| `parent`    | Parent comes before its child, and its subtree has not ended |
| `region`    | Null root key, instance and slot keys, at most one root      |
| `place`     | Parent and child position bounds, and no owned elements      |
| `path`      | Repository-relative source paths                             |

If a case has an `expansion`, replace the single `@repeat@` marker in
`text` with `expansion.text` repeated `expansion.times` times. The file
size cases expand an ignored string. The row limit cases expand a row
with its leading comma. Encode the result as UTF-8 before the read.

The corpus leaves out inputs that serde and `JSON.parse` handle
differently. These include integer values written as `5.0`, `1e2`, or
`-0`, integers above 2^53, repeated object keys, and lone Unicode surrogates.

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
