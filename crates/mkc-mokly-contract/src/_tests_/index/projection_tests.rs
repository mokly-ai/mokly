//! Check links and current screen selections retain index order and authored text.

use crate::index_records::ViewAxes;
use crate::index_values::{ColorScheme, Viewport};

use super::support::{parse, valid};

#[test]
fn an_additive_live_marker_does_not_change_receiver_views() {
    let mut document = valid();
    let before = parse(&document).unwrap();
    document["screens"][0]["views"][0]["live"] = serde_json::json!(true);
    let component = &mut document["components"][0];
    let path = component["path"].as_str().unwrap().to_owned();
    let marked = &mut component["views"][0];
    let (viewport, scheme) = (
        serde_json::from_value(marked["viewport"].clone()).unwrap(),
        serde_json::from_value(marked["colorScheme"].clone()).unwrap(),
    );
    marked["live"] = serde_json::json!(true);
    let after = parse(&document).unwrap();
    assert_eq!(
        after.current_screens()[0].views,
        before.current_screens()[0].views
    );
    assert_eq!(
        after.changes_count().unwrap().total(),
        before.changes_count().unwrap().total()
    );
    assert!(after.takes_comment(&path, viewport, scheme, true));
    assert!(after.takes_comment(
        "components/action",
        Viewport::Desktop,
        ColorScheme::Light,
        true
    ));
}

#[test]
fn counted_records_and_screens_keep_the_published_order_and_titles() {
    let index = parse(&valid()).unwrap();
    assert_eq!(
        index
            .counted_records()
            .iter()
            .map(|record| (record.path.as_str(), record.title.as_str()))
            .collect::<Vec<_>>(),
        [
            ("product", "Product overview"),
            ("product/browse/details", "Details"),
            ("product/browse/home", "Home"),
            ("product/removed-page", "Removed page"),
            ("product/browse/home/retired", "Removed screen"),
        ]
    );
    assert_eq!(index.changes_count().unwrap().total(), 5);
    assert_eq!(
        index
            .current_screens()
            .iter()
            .map(|screen| (screen.path.as_str(), screen.title.as_str()))
            .collect::<Vec<_>>(),
        [
            ("product/browse/details", "Details"),
            ("product/browse/home", "Home"),
            ("product/browse/home/empty", "Empty"),
        ]
    );
    assert_eq!(
        index.current_screens()[0].views,
        [
            ViewAxes {
                viewport: Viewport::Mobile,
                color_scheme: ColorScheme::Light
            },
            ViewAxes {
                viewport: Viewport::Desktop,
                color_scheme: ColorScheme::Light
            },
        ]
    );
}

#[test]
fn a_comment_starts_on_a_view_of_a_screen_or_a_component() {
    let index = parse(&valid()).unwrap();
    for path in [
        "product/browse/home",
        "components/action",
        "components/action/default",
    ] {
        for on_part in [false, true] {
            let takes = |scheme| index.takes_comment(path, Viewport::Desktop, scheme, on_part);
            assert!(takes(ColorScheme::Light), "{path}");
            assert!(!takes(ColorScheme::Dark), "{path}");
        }
    }
}

#[test]
fn an_entry_without_views_takes_a_comment_on_the_whole_alone() {
    let index = parse(&valid()).unwrap();
    let takes =
        |path, on_part| index.takes_comment(path, Viewport::Desktop, ColorScheme::Dark, on_part);
    for path in ["guide", "tour"] {
        assert!(takes(path, false), "{path}");
        assert!(!takes(path, true), "{path}");
    }
    assert!(!takes("product/removed-page", false));
    assert!(!takes("absent", false));
}
