//! A Changes build of a catalogue with two parts writes the element map of each
//! current view, from the render of that view's own document.

use std::fs;

use mokly_model::routes;

mod changes_support;
#[expect(
    dead_code,
    reason = "this test reads only the output of the part shapes"
)]
#[path = "changes_support/part_shapes.rs"]
mod part_shapes;

#[test]
fn a_changes_build_of_two_parts_writes_each_current_view_map_from_its_own_document() {
    let directory = part_shapes::build_site(part_shapes::FLAT, part_shapes::PARTS);
    let site = directory.path().join(part_shapes::SITE);
    let index = part_shapes::index(&site);
    let mut maps = Vec::new();
    for screen in &index.screens {
        let (own, other) = match screen.entry.path.as_str() {
            "home" => ("specs/home.screen.html", "other/specs/settings.screen.html"),
            "settings" => ("other/specs/settings.screen.html", "specs/home.screen.html"),
            path => panic!("unexpected screen {path}"),
        };
        for view in &screen.visual.views {
            let path = routes::element_map(&view.document_key);
            let map = fs::read_to_string(site.join(&path))
                .unwrap_or_else(|error| panic!("{path}: {error}"));
            assert!(map.contains(own) && !map.contains(other), "{path}: {map}");
            maps.push(path);
        }
    }
    maps.sort();
    maps.dedup();
    assert_eq!(maps.len(), 4, "{maps:?}");
}
