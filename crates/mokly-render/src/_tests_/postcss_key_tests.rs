//! One file under two PostCSS modules of one context keeps a result for each module,
//! and a repeat under one module reuses the result of that module. A context that its
//! lease retires keeps no result after the next purge, and another context keeps its own.

use std::sync::{Arc, Mutex};

use mokly_css::types::CssProcessor;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::postcss_evidence::Evidence;
use mokly_sidecar::results::Css;
use mokly_sidecar::wire::MethodResult;
use unimock::{MockFn, Unimock, matching};

use crate::leases::ContextLease;
use crate::postcss_cache::CssCache;

use super::postcss_support::processor;

#[test]
fn one_file_under_two_modules_keeps_a_result_for_each_module() {
    let requests = Arc::new(Mutex::new(Vec::new()));
    let recorded = requests.clone();
    let pool = Arc::new(Unimock::new((
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                let Call::ProcessCss(params) = call else {
                    panic!("expected a PostCSS request");
                };
                recorded.lock().unwrap().push(params.postcss.clone());
                Ok(MethodResult::Css(Css {
                    read_evidence: Evidence::default(),
                    unmapped_dependency_directories: None,
                    text: format!("/* {} */", params.postcss),
                    dependencies: Vec::new(),
                }))
            })),
        PoolMock::release_context
            .each_call(matching!("context"))
            .returns(()),
    )));
    let mut postcss = processor(pool, Arc::new(Unimock::new(())));
    postcss.modules.insert(
        "ui/postcss.mjs".into(),
        MessageText::from(fixed!("parts["))
            .input(1)
            .fixed(fixed!("].postcss")),
    );
    let shared = Arc::new(postcss);
    let root =
        |module: &str| shared.for_root(module, shared.tree.clone(), Arc::new(Unimock::new(())));
    let [first, second] = [root("postcss.mjs"), root("ui/postcss.mjs")];
    let texts = [&first, &second, &first].map(|root| {
        root.process("tokens.css", ".a {}", &Default::default())
            .unwrap()
            .text
    });
    assert_eq!(
        texts,
        [
            "/* postcss.mjs */",
            "/* ui/postcss.mjs */",
            "/* postcss.mjs */"
        ]
    );
    assert_eq!(*requests.lock().unwrap(), ["postcss.mjs", "ui/postcss.mjs"]);
}

#[test]
fn retiring_a_context_purges_its_results_and_keeps_those_of_another_context() {
    let pool = Arc::new(Unimock::new((
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, call| {
                let Call::ProcessCss(params) = call else {
                    panic!("expected a PostCSS request");
                };
                Ok(MethodResult::Css(Css {
                    read_evidence: Evidence::default(),
                    unmapped_dependency_directories: None,
                    text: format!("/* {} */", params.context),
                    dependencies: Vec::new(),
                }))
            })),
        PoolMock::release_context
            .each_call(matching!(_))
            .returns(()),
    )));
    let cache = Arc::new(Mutex::new(CssCache::default()));
    let attempt = |context: &str| {
        let mut postcss = processor(pool.clone(), Arc::new(Unimock::new(())));
        postcss.side.context = context.into();
        postcss.lease = Arc::new(ContextLease::new(
            context.into(),
            "settings".into(),
            pool.clone(),
            cache.lock().unwrap().releases.clone(),
        ));
        postcss.cache = cache.clone();
        let postcss = Arc::new(postcss);
        postcss
            .for_root(
                "postcss.mjs",
                postcss.tree.clone(),
                Arc::new(Unimock::new(())),
            )
            .process("tokens.css", ".a {}", &Default::default())
            .unwrap();
        postcss
    };
    let [ended, _kept] = [attempt("ended"), attempt("kept")];
    ended.lease.retire();
    let mut cache = cache.lock().unwrap();
    cache.purge();
    let texts = cache
        .records
        .values()
        .map(|record| record.result.text.as_str())
        .collect::<Vec<_>>();
    assert_eq!(texts, ["/* kept */"]);
}
