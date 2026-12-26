//! A `url()` of a linked stylesheet starts from the real folder of the stylesheet.

use std::fs;

use super::relative_import_tests::consumer;
use super::stylesheet_watch_alias_tests::generation;
use super::support::{Consumer, link_directory};

/// The route and the bytes of the one asset that the stylesheet names.
fn asset(consumer: &Consumer, misses: &[&str]) -> (String, String) {
    let generation = generation(consumer, misses);
    let css = generation.resource("styles/app/theme.css").unwrap();
    let css = String::from_utf8(css.unwrap()).unwrap();
    let (_, url) = css.split_once("url(\"../../").expect(&css);
    let (route, _) = url.split_once('"').unwrap();
    let file = route.split('?').next().unwrap();
    let bytes = generation.resource(file).unwrap().unwrap();
    (route.into(), String::from_utf8(bytes).unwrap())
}

#[test]
fn an_asset_url_of_a_linked_package_starts_from_its_real_folder() {
    const STORE: &str = "app/node_modules/.pnpm/theme@1/node_modules";
    for (url, files, route, bytes) in [
        (
            "../pic.svg",
            &[
                ("packages/pic.svg", "real"),
                ("app/node_modules/pic.svg", "written"),
            ][..],
            "assets/packages/pic.svg",
            "real",
        ),
        (
            "../pic.svg?v#id",
            &[("packages/pic.svg", "real")],
            "assets/packages/pic.svg?v#id",
            "real",
        ),
        // The written name stays when it reaches the same file.
        (
            "./pic.svg",
            &[("packages/ui/pic.svg", "own")],
            "assets/node_modules/ui/pic.svg",
            "own",
        ),
        // Nothing lies beside the real folder, so the file of the written path stays.
        (
            "../pic.svg",
            &[("app/node_modules/pic.svg", "written")],
            "assets/node_modules/pic.svg",
            "written",
        ),
    ] {
        let consumer = consumer(&format!(".entry {{ background: url('{url}') }}"));
        for (file, text) in files {
            consumer.write(file, text);
        }
        let (found, text) = asset(&consumer, &["no-record"]);
        assert_eq!((found.as_str(), text.as_str()), (route, bytes), "{url}");
    }

    // No asset route can name the store, so an equal copy stays.
    let consumer = consumer("");
    consumer.write("app/theme.css", "@import 'theme/entry.css';");
    consumer.write(
        &format!("{STORE}/theme/entry.css"),
        ".entry { background: url('../tokens/pic.svg') }",
    );
    consumer.write(&format!("{STORE}/tokens/pic.svg"), "equal");
    consumer.write("app/node_modules/tokens/pic.svg", "equal");
    link_directory(
        &consumer.root().join(STORE).join("theme"),
        &consumer.root().join("app/node_modules/theme"),
    );
    let (route, _) = asset(&consumer, &["no-record"]);
    assert_eq!(route, "assets/node_modules/tokens/pic.svg");
}

/// The files of a dependency root have logical names. The first root is `app/node_modules`.
#[test]
fn an_asset_url_that_leaves_a_dependency_root_starts_from_the_folder_of_the_root() {
    for (root, route) in [
        ("app/node_modules", "assets/app/pic.svg"),
        ("node_modules", "assets/pic.svg"),
    ] {
        let consumer = consumer("");
        consumer.write("app/theme.css", "@import 'shade/entry.css';");
        consumer.write(
            &format!("{root}/shade/entry.css"),
            ".entry { background: url('../../pic.svg') }",
        );
        consumer.write("app/pic.svg", "app");
        consumer.write("pic.svg", "repository");
        assert_eq!(asset(&consumer, &["no-record"]).0, route);
    }
}

/// Mokly does not follow a link of a repository folder.
#[test]
fn a_link_beside_the_real_folder_of_a_linked_package_gives_no_asset() {
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("pic.svg"), "outside").unwrap();
    let consumer = consumer(".entry { background: url('../beside/pic.svg') }");
    link_directory(outside.path(), &consumer.root().join("packages/beside"));
    consumer.write("app/node_modules/beside/pic.svg", "written");
    let (route, bytes) = asset(&consumer, &["no-record"]);
    assert_eq!(route, "assets/node_modules/beside/pic.svg");
    assert_eq!(bytes, "written");
}

#[test]
fn a_new_asset_beside_the_real_folder_of_a_linked_package_rebuilds_the_stylesheet() {
    let consumer = consumer(".entry { background: url('../pic.svg') }");
    consumer.write("app/node_modules/pic.svg", "written");
    assert_eq!(asset(&consumer, &["no-record"]).1, "written");

    consumer.write("packages/pic.svg", "real");
    assert_eq!(asset(&consumer, &["stamp-mismatch"]).1, "real");
}
