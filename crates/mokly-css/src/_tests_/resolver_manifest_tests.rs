//! A package manifest gives the stylesheet that esbuild selects from the same bytes.

use crate::resolver::ImportResolver;

use super::resolver_with_files;

#[test]
fn a_manifest_reads_as_esbuild_reads_it() {
    for (manifest, request, expected) in [
        (
            "\u{feff}{\"exports\":{\"./x\":\"./a.css\"}}",
            "theme/x",
            Some("a.css"),
        ),
        ("\u{feff}{\"main\":\"./b.css\"}", "theme", Some("b.css")),
        ("\u{feff}{\"exports\":null}", "theme/x", Some("x/index.css")),
        (r#"{"style":"","main":"./a.css"}"#, "theme", Some("a.css")),
        (r#"{"style":"","main":""}"#, "theme", Some("index.css")),
        (
            r#"{"style":"./","main":"./b.css"}"#,
            "theme",
            Some("index.css"),
        ),
        (
            r#"{"style":".","main":"./b.css"}"#,
            "theme",
            Some("index.css"),
        ),
        (
            r#"{"style":"/","main":"./b.css"}"#,
            "theme",
            Some("index.css"),
        ),
        (
            r#"{"style":"./x/","main":"./b.css"}"#,
            "theme",
            Some("x/index.css"),
        ),
        (
            r#"{"style":"./gone/","main":"./b.css"}"#,
            "theme",
            Some("b.css"),
        ),
        (
            r#"{"style":"/a.css","main":"./b.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (
            r#"{"style":"./script/","main":"./b.css"}"#,
            "theme",
            Some("b.css"),
        ),
        (
            r#"{"style":"./script","main":"./b.css"}"#,
            "theme",
            Some("b.css"),
        ),
        ("{}", "theme/both", Some("both.css")),
        (r#"{"\ud800":1,"style":"./a.css"}"#, "theme", Some("a.css")),
        (
            r#"{"style":"./a.css","style":"./b.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (
            r#"{"style":"","style":"./b.css","main":"./a.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (
            r#"{"exports":"./a.css","exports":"./b.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (r#"{"exports":""}"#, "theme", None),
        (
            r#"{"unused":[1e999,"\ud800"],"style":"./a.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (r#"["./a.css"]"#, "theme", Some("index.css")),
    ] {
        let resolver = resolver_with_files(
            &[
                ("node_modules/theme/package.json", manifest),
                ("node_modules/theme/a.css", ""),
                ("node_modules/theme/b.css", ""),
                ("node_modules/theme/x/index.css", ""),
                ("node_modules/theme/script.js", ""),
                ("node_modules/theme/both.tsx", ""),
                ("node_modules/theme/both.css", ""),
                ("node_modules/theme/index.css", ""),
            ],
            &[],
        );
        assert_eq!(
            resolver.resolve("styles/entry.css", request).ok(),
            expected.map(|file| format!("node_modules/theme/{file}")),
            "{manifest} {request}"
        );
    }
}
