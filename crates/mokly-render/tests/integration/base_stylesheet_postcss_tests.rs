//! Physical PostCSS roots stay isolated even when plain CSS can share head records.

use std::fs;

use super::base_stylesheet_differential_tests::assert_base;
use super::base_stylesheet_support::{Fixture, generation};
use super::support::{link_directory, unlink_directory};

const CONFIG: &str = r#"{"roots":[{"dir":"specs","files":["**/*.screen.html"]}],"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["main.css"]}]}"#;

#[test]
fn changed_postcss_module_keeps_the_historical_plugin_output() {
    let fixture = Fixture::with_files(&[
        ("mokly.config.json", CONFIG),
        (
            "postcss.mjs",
            "export default {plugins:[{postcssPlugin:'fixture',Declaration(d){if(d.prop==='--selection') d.value='base';}}]};",
        ),
    ]);
    fixture.head.write("postcss.mjs", "export default {plugins:[{postcssPlugin:'fixture',Declaration(d){if(d.prop==='--selection') d.value='head';}}]};");
    let head = fixture.head.generation(fixture.head.prepare().unwrap());
    assert_eq!(
        head.resource("styles/main.css").unwrap().unwrap(),
        b".equal {\n  --selection: head;\n}\n"
    );
    assert_base(
        &fixture,
        ".equal {\n  --selection: base;\n}\n",
        &["no-record"],
    );
}

#[test]
fn a_base_read_through_a_workspace_link_is_reused_until_its_file_changes() {
    let fixture = Fixture::with_setup(
        &[
            (
                "mokly.config.json",
                r#"{"roots":[{"dir":"specs","files":["**/*.screen.html"]}],"postcss":"postcss.mjs","moduleResolution":{"packageRoots":["vendor"]},"stylesheets":[{"match":"**","stylesheets":["main.css"]}]}"#,
            ),
            ("vendor/package.json", r#"{"name":"vendor"}"#),
            ("packages/ui/package.json", r#"{"name":"@acme/ui"}"#),
            ("packages/ui/data.txt", "first"),
        ],
        &|head| {
            let link = head.repository().join("vendor/node_modules/@acme/ui");
            fs::create_dir_all(link.parent().unwrap()).unwrap();
            link_directory(&head.repository().join("packages/ui"), &link);
            head.write(
                "postcss.mjs",
                &format!(
                    "import {{readFileSync}} from 'node:fs'; export default {{plugins:[{{postcssPlugin:'fixture',Declaration(d){{if(d.prop==='--selection') d.value=readFileSync({:?},'utf8');}}}}]}};",
                    link.join("data.txt")
                ),
            );
        },
    );
    let runtime = fixture.base_runtime(false);
    for (text, misses) in [
        ("first", &["no-record"][..]),
        ("first", &[]),
        ("second", &["stamp-mismatch"]),
        ("second", &[]),
    ] {
        fixture.head.write("packages/ui/data.txt", text);
        let (base, found) = generation(&runtime, &fixture.head);
        assert_eq!(found, misses, "{text}");
        let css = base.resource("styles/main.css").unwrap().unwrap();
        assert_eq!(
            String::from_utf8(css).unwrap(),
            format!(".equal {{\n  --selection: {text};\n}}\n")
        );
    }
    fixture.head.write("packages/next/data.txt", "moved");
    let root = fixture.head.repository();
    let link = root.join("vendor/node_modules/@acme/ui");
    unlink_directory(&link);
    link_directory(&root.join("packages/next"), &link);
    let (_, found) = generation(&runtime, &fixture.head);
    assert_eq!(found, ["stamp-mismatch"], "a moved link");
}
