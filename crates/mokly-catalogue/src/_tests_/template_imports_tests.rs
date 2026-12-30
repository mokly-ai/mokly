//! A lookup takes the paths that esbuild takes, and only another match or folder differs.

use std::sync::Arc;

use super::{TemplateFolder, TemplatePattern};

const SCRIPTS: &str = r"^(?:[^/]*(?:/|$))*[^/]*\.js$";

fn folder(below: &str, expression: &str, nested: bool) -> TemplateFolder {
    TemplateFolder {
        start: "/repo/kit".into(),
        below: below.into(),
        pattern: Arc::new(TemplatePattern::new(expression, nested)),
        files: ["a.js".into()].into(),
        folders: if nested {
            ["old".into()].into()
        } else {
            [].into()
        },
    }
}

#[test]
fn a_rule_takes_paths_at_each_depth_and_a_broken_rule_takes_none() {
    let rule = TemplatePattern::new(SCRIPTS, true);
    let takes = ["a.js", "c/d/a.js", ".a.js", "a.ts", "a.js/b"].map(|path| rule.takes(path));
    assert_eq!(takes, [true, true, true, false, false]);
    assert!(!TemplatePattern::new("(", true).takes("("));
}

#[test]
fn only_a_new_or_a_lost_match_or_folder_differs() {
    let nested = folder("c/", r"^(?:[^/]*(?:/|$))*a\.js$", true);
    for (name, file, folder, differs) in [
        ("a.js", true, false, false),
        ("a.js", false, false, true),
        ("a.js", false, true, true),
        ("b.js", true, false, false),
        ("b.js", false, false, false),
        ("old", false, true, false),
        ("old", false, false, true),
        ("new", false, true, true),
        ("node_modules", false, true, false),
        ("dist", false, true, false),
    ] {
        assert_eq!(
            nested.differs(name, file, folder),
            differs,
            "{name} {file} {folder}"
        );
    }
    let flat = folder("", r"^[^/]*\.js$", false);
    assert!(flat.differs("b.js", true, false));
    assert!(!flat.differs("new", false, true));
}
