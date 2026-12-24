//! A Markdown asset stays public beside a stylesheet, and private behind an authoring input.

use std::fs;

use tempfile::TempDir;

mod support;

/// A guide that shows an image, and a stylesheet that reads the image by `asset`.
fn fixture(asset: &str) -> TempDir {
    let directory = TempDir::new().unwrap();
    let css = format!(".x {{ background: url('{asset}') }}");
    for (name, text) in [
        (
            "mokly.config.json",
            r#"{"stylesheets":[{"match":"**","stylesheets":["css/base.css"]}]}"#,
        ),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<h1>Home</h1>",
        ),
        ("specs/guide.md", "# Guide\n\n![Shared](./ui/shared.svg)\n"),
        (
            "specs/ui/shared.svg",
            "<svg xmlns=\"http://www.w3.org/2000/svg\"/>",
        ),
        ("css/base.css", &css),
    ] {
        let path = directory.path().join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }
    directory
}

#[test]
fn an_explicit_markdown_asset_can_also_have_a_delivered_css_copy() {
    let directory = fixture("../specs/ui/shared.svg");
    let (generation, _) = support::prepare(directory.path(), 2 * 1024 * 1024, 2);
    let generation = generation.unwrap();
    let summary = generation.render_all().unwrap();
    assert!(summary.closure.contains("specs/ui/shared.svg"));
    assert!(
        !generation
            .catalogue()
            .model
            .sources
            .contains(&"specs/ui/shared.svg".into())
    );
    assert!(
        generation
            .resource("assets/specs/ui/shared.svg")
            .unwrap()
            .is_some()
    );
}

#[cfg(unix)]
mod linked {
    use std::fs;
    use std::os::unix::fs::symlink;

    use mokly_css::types::OpaqueAsset;
    use mokly_graph::delivery_inputs::{DeliveryInputs, ImportedAsset};
    use mokly_model::material::digest;
    use tempfile::TempDir;

    use super::{fixture, support};

    const LINKED: &str = "node_modules/ui/shared.svg";
    const TARGET: &str = "specs/ui/shared.svg";

    fn linked_fixture() -> TempDir {
        let directory = fixture("../node_modules/ui/shared.svg");
        let root = directory.path();
        fs::create_dir(root.join("node_modules")).unwrap();
        symlink(root.join("specs/ui"), root.join("node_modules/ui")).unwrap();
        symlink(root.join("specs/ui"), root.join("shared")).unwrap();
        directory
    }

    #[test]
    fn a_markdown_asset_stays_public_when_css_reads_it_through_a_workspace_link() {
        let directory = linked_fixture();
        let (generation, _) = support::prepare(directory.path(), 2 * 1024 * 1024, 2);
        let generation = generation.unwrap();
        let summary = generation.render_all().unwrap();
        assert!(summary.closure.contains(TARGET));
        let sources = &generation.catalogue().model.sources;
        assert!(sources.contains(&LINKED.into()));
        assert!(!sources.contains(&TARGET.into()));
    }

    #[test]
    fn a_markdown_asset_that_a_module_imports_stays_private_beside_a_css_link() {
        for listed in [TARGET, "shared/shared.svg"] {
            let directory = linked_fixture();
            let source = fs::canonicalize(directory.path().join(TARGET)).unwrap();
            let inputs = DeliveryInputs {
                imported_assets: vec![ImportedAsset {
                    module: "specs/example.mjs".into(),
                    asset: OpaqueAsset {
                        path: listed.into(),
                        digest: digest(&fs::read(&source).unwrap()),
                        source,
                        aliases: vec![],
                    },
                }],
                ..Default::default()
            };
            let (generation, _) =
                support::prepare_with_inputs(directory.path(), 2 * 1024 * 1024, 2, inputs);
            let generation = generation.unwrap();
            let sources = &generation.catalogue().model.sources;
            assert!(sources.contains(&TARGET.into()), "{listed}: {sources:?}");
            let error = generation.render_all().unwrap_err();
            let refused = "specs/guide.md:3:1: [mokly-html/build-invalid] resource ./ui/shared.svg";
            assert!(error.to_string().contains(refused), "{listed}: {error}");
        }
    }
}
