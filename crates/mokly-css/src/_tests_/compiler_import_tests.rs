//! The bundle says which imports used package lookup.

use crate::types::StylesheetBundler;

use super::{compiler, root};

#[test]
fn a_bare_import_of_a_folder_beside_its_stylesheet_is_no_package_import() {
    let compiler = compiler(
        &[
            ("css/base.css", "@import 'dark'; @import 'theme';"),
            ("css/dark/package.json", r#"{"style":"./skin.css"}"#),
            ("css/dark/skin.css", ".dark { color: red }"),
            ("node_modules/theme/index.css", ".theme { color: red }"),
        ],
        false,
    );
    let bundle = compiler.bundle(&root()).unwrap();
    let packages: Vec<_> = bundle
        .imported_by
        .iter()
        .map(|(path, origin)| (path.as_str(), origin.package_import))
        .collect();
    assert_eq!(
        packages,
        [
            ("css/base.css", false),
            ("css/dark/skin.css", false),
            ("node_modules/theme/index.css", true),
        ]
    );
}
