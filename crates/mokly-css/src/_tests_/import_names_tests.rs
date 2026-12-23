//! Selected names reach only their own imports, and the authored names return.

use crate::import_names::ImportNames;

#[test]
fn selected_imports_keep_their_form_and_conditions_and_get_their_names_back() {
    let source = "@import 'ui/a.css' layer(ui) supports(display: grid) screen;\n@import url(ui/b.css) print;\n@import \"./local.css\";\n@import 'https://cdn.example/x.css';\n@reference 'ui/a.css';\n@config 'ui/a.css';\n.a::after { content: 'ui/a.css' }\n";
    let (given, names) = ImportNames::select("css/main.css", source, |name| {
        Ok(name
            .strip_prefix("ui/")
            .map(|file| format!("../packages/it\"s/src/{file}")))
    })
    .unwrap();
    assert_eq!(
        given,
        "@import \"../packages/it\\\"s/src/a.css\" layer(ui) supports(display: grid) screen;\n@import url(\"../packages/it\\\"s/src/b.css\") print;\n@import \"./local.css\";\n@import 'https://cdn.example/x.css';\n@reference 'ui/a.css';\n@config 'ui/a.css';\n.a::after { content: 'ui/a.css' }\n"
    );
    assert_eq!(
        names.restore("css/main.css", given).unwrap(),
        "@import \"ui/a.css\" layer(ui) supports(display: grid) screen;\n@import url(\"ui/b.css\") print;\n@import \"./local.css\";\n@import 'https://cdn.example/x.css';\n@reference 'ui/a.css';\n@config 'ui/a.css';\n.a::after { content: 'ui/a.css' }\n"
    );
}
