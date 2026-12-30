//! Package exports select the stylesheet that esbuild selects for the same request.

use crate::resolver::ImportResolver;

use super::resolver_with_files;

#[test]
fn style_exports_follow_the_key_and_path_rules_of_esbuild() {
    for (exports, request, expected) in [
        (r#"{"./f/":"./x/"}"#, "/f/a.css", Some("x/a.css")),
        (r#"{"./f/":"./x/","./*":null}"#, "/f/a.css", Some("x/a.css")),
        (r#"{"./f/":"./x"}"#, "/f/a.css", None),
        (r#"{"./f/":["./x","./x/"]}"#, "/f/a.css", None),
        (
            r#"{"./x/":"./a.css","./*":"./b.css"}"#,
            "/x/",
            Some("a.css"),
        ),
        (
            r#"{"./x/":"./","./x/*":"./b.css"}"#,
            "/x/a.css",
            Some("b.css"),
        ),
        (
            r#"{"./x/*":"./b.css","./x/y/":"./"}"#,
            "/x/y/a.css",
            Some("a.css"),
        ),
        (r#"{"./f/":"./x/"}"#, "/f/", Some("x/index.css")),
        (r#"{"./f/":"./x/"}"#, "/f//a.css", Some("x/a.css")),
        (r#"{"./f/":"./"}"#, "/f/", None),
        (r#"{"./f/":"./"}"#, "/f/../a.css", Some("a.css")),
        (r#"{"./f/":"./x/"}"#, "/f/../a.css", Some("a.css")),
        (r#"{"./f/*":"./x/*"}"#, "/f/a.css/", None),
        (r#"{"./f/*":"./x/*"}"#, "/f/../a.css", Some("a.css")),
        (r#""./x//a.css""#, "", Some("x/a.css")),
        (r#""./x/""#, "", None),
        (r#""./%61.css""#, "", Some("a.css")),
        (r#""./a%20b.css""#, "", Some("a b.css")),
        (r#""./x%2fa.css""#, "", None),
        (r#""./x%5Ca.css""#, "", None),
        (r#""./a%.css""#, "", None),
        (r#"["./x%2fa.css","./a.css"]"#, "", None),
        (r#"{"./*":"./*.css"}"#, "/%61", Some("a.css")),
        (r#"{"./*":"./*.css"}"#, "/x/y/../a", None),
        (
            r#"{"style":"./a.css","style":"./b.css"}"#,
            "",
            Some("a.css"),
        ),
        (r#"{"style":"./a.css","style":null}"#, "", Some("a.css")),
        (r#"{"style":null,"style":"./a.css"}"#, "", None),
        (
            r#"{"style":{"y":null},"style":"./b.css"}"#,
            "",
            Some("b.css"),
        ),
        (r#"{"./y":"./a.css","./y":"./b.css"}"#, "/y", Some("a.css")),
        (r#"{"./*":"./a.css","./*":"./b.css"}"#, "/y", Some("a.css")),
        (r#"{"./x/*y":"./a.css"}"#, "/x/y", None),
        (r#"{"./x/*y":"./a.css","./x/*":null}"#, "/x/y", None),
        (r#"{"./x/y*":"./a.css"}"#, "/x/y", Some("a.css")),
        (
            r#"{"./*":"./b.css","./*.css":"./a.css"}"#,
            "/y.css",
            Some("a.css"),
        ),
        (
            r#"{"./*":"./b.css","./*.css":"./a.css"}"#,
            "/.css",
            Some("b.css"),
        ),
        (r#"{"./y":"./a.css","default":"./b.css"}"#, "/y", None),
        (r#"{"node":{"./y":"./a.css"}}"#, "/y", None),
        (
            r#"{"style":{"./y":"./a.css","default":"./b.css"}}"#,
            "",
            None,
        ),
        (
            r#"[{"./y":"./a.css","style":"./a.css"},"./b.css"]"#,
            "",
            Some("b.css"),
        ),
        (r#"{"./*":"./*.css"}"#, "/a*b", None),
        (r#""./a.css","exports":"./b.css""#, "", Some("a.css")),
    ] {
        let manifest = format!(r#"{{"name":"theme","exports":{exports}}}"#);
        let resolver = resolver_with_files(
            &[
                ("node_modules/theme/package.json", manifest.as_str()),
                ("node_modules/theme/a.css", ""),
                ("node_modules/theme/b.css", ""),
                ("node_modules/theme/a b.css", ""),
                ("node_modules/theme/%61.css", ""),
                ("node_modules/theme/a%.css", ""),
                ("node_modules/theme/x%2fa.css", ""),
                ("node_modules/theme/x/a.css", ""),
                ("node_modules/theme/x/index.css", ""),
                ("node_modules/theme/index.css", ""),
                ("node_modules/theme/a*b.css", ""),
            ],
            &[],
        );
        assert_eq!(
            resolver
                .resolve("styles/entry.css", &format!("theme{request}"))
                .ok(),
            expected.map(|file| format!("node_modules/theme/{file}")),
            "{exports} {request}"
        );
    }
}

#[test]
fn a_nearer_package_without_the_requested_stylesheet_keeps_the_outer_copy() {
    for exports in [
        r#"{"./new.css":"./new.css"}"#,
        r#"{"./old.css":"./absent.css"}"#,
        r#"{"./old.css":"./dist%2fold.css"}"#,
        r#"{"style":null}"#,
    ] {
        let manifest = format!(r#"{{"name":"theme","exports":{exports}}}"#);
        let resolver = resolver_with_files(
            &[
                ("styles/node_modules/theme/package.json", manifest.as_str()),
                ("styles/node_modules/theme/new.css", ""),
                ("node_modules/theme/old.css", ""),
            ],
            &[],
        );
        assert_eq!(
            resolver
                .resolve("styles/entry.css", "theme/old.css")
                .unwrap(),
            "node_modules/theme/old.css",
            "{exports}"
        );
    }
}
