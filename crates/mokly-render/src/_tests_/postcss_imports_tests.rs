//! Plugins get the path of each workspace source, and the result keeps the authored names.

use std::sync::{Arc, Mutex};

use mokly_css::resolver::ImportResolverMock;
use mokly_css::types::CssProcessor;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::wire::MethodResult;
use unimock::{MockFn, Unimock, matching};

use super::postcss_support::{css, processor};

const AUTHORED: &str = "@import \"ui/a.css\" layer(ui);";

/// The text that the plugins get for an import of `importer` that selects `target`.
fn given(root: &str, importer: &str, target: &str) -> String {
    let given = Arc::new(Mutex::new(String::new()));
    let sent = given.clone();
    let pool = Arc::new(Unimock::new((
        PoolMock::request
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                let Call::ProcessCss(params) = call else {
                    panic!("only PostCSS runs")
                };
                sent.lock().unwrap().clone_from(&params.text);
                let MethodResult::Css(mut result) = css(Vec::new()) else {
                    unreachable!()
                };
                result.text = params.text;
                Ok(MethodResult::Css(result))
            })),
        PoolMock::release_context
            .next_call(matching!("context"))
            .returns(()),
    )));
    let target = target.to_owned();
    let resolver = Arc::new(Unimock::new(
        ImportResolverMock::workspace_source
            .next_call(matching!(_, "ui/a.css"))
            .answers_arc(Arc::new(move |_, _, _| Ok(Some(target.clone())))),
    ));
    let tree = Arc::new(Unimock::new(()));
    let mut postcss = processor(pool, tree.clone());
    postcss.side.source_root = root.into();
    let processed = Arc::new(postcss)
        .for_root("postcss.mjs", tree, resolver)
        .process(importer, AUTHORED, &Default::default())
        .unwrap();
    assert_eq!(processed.text, AUTHORED);
    given.lock().unwrap().clone()
}

#[test]
fn an_import_names_its_workspace_source_from_the_side_of_the_importer() {
    let target = "packages/ui/src/a.css";
    for (importer, name) in [
        ("app/css/main.css", "../../packages/ui/src/a.css"),
        ("packages/ui/src/main.css", "./a.css"),
        ("node_modules/kit/main.css", "/base/packages/ui/src/a.css"),
    ] {
        assert_eq!(
            given("/base", importer, target),
            format!("@import \"{name}\" layer(ui);")
        );
    }
}

#[test]
fn an_import_keeps_its_name_when_a_plugin_would_misread_the_source_path() {
    for (root, importer, target) in [
        ("/base", "main.css", "packages/#ui/a.css"),
        ("/base", "main.css", "packages/ui?/a.css"),
        ("/base", "main.css", "packages/\"ui\"/a.css"),
        ("//server/share", "node_modules/kit/main.css", "ui/a.css"),
    ] {
        assert_eq!(given(root, importer, target), AUTHORED, "{target}");
    }
}
