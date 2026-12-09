//! A Changes build of a catalogue with two parts writes the element map of each
//! current view, from the render of that view's own document.

use std::fs;

use mokly_model::{readers, routes};

use super::part_shapes;

#[test]
fn a_changes_build_of_two_parts_writes_each_current_view_map_from_its_own_document() {
    let directory = part_shapes::build_site(part_shapes::FLAT, part_shapes::PARTS);
    let site = directory.path().join(part_shapes::SITE);
    let index = part_shapes::index(&site);
    let mut maps = Vec::new();
    for screen in &index.screens {
        let path = screen.fields().entry.path.as_str();
        let family = screen.variant_of().unwrap_or(path);
        let text =
            fs::read_to_string(site.join(format!("mokly-viewer/entries/{family}.json"))).unwrap();
        let file = readers::detail(&text).unwrap();
        let detail = file.entries().find(|entry| entry.path() == path).unwrap();
        let (own, other) = match path {
            "home" => ("specs/home.screen.html", "other/specs/settings.screen.html"),
            "settings" => ("other/specs/settings.screen.html", "specs/home.screen.html"),
            path => panic!("unexpected screen {path}"),
        };
        for view in detail.views() {
            let path = routes::element_map(view.document_key());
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
