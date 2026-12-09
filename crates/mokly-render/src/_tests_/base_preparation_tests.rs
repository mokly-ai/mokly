//! A Serve base attempt prepares its PostCSS context, and a head runtime never takes the base rule.

use std::sync::{Arc, Mutex};

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_sidecar::methods::Call;
use mokly_sidecar::postcss_preparation::PostcssPreparation;

use crate::runtime::Runtime;

use super::bundle_preparation_support::{base, base_side, config, head, serve_head};

/// The preparation of each `bundle` request that one description of `config` sends.
fn preparations(
    runtime: &Runtime,
    calls: &Mutex<Vec<Call>>,
    config: &ResolvedConfig,
) -> Vec<Option<PostcssPreparation>> {
    runtime.describe(config, &[]).unwrap();
    calls
        .lock()
        .unwrap()
        .iter()
        .filter_map(|call| match call {
            Call::Bundle(request) => Some(request.preparation.clone()),
            _ => None,
        })
        .collect()
}

#[test]
fn a_base_graph_preparation_of_a_serve_head_prepares_its_base_context() {
    let calls = Arc::new(Mutex::new(Vec::new()));
    let base = base(&serve_head(calls.clone()));
    let base_context = format!("{}:", base_side().identity);
    let prepared: Vec<_> = preparations(&base, &calls, &config(true))
        .iter()
        .map(|preparation| {
            preparation.as_ref().map(|preparation| {
                (
                    preparation.context.starts_with(&base_context),
                    preparation.modules.clone(),
                )
            })
        })
        .collect();
    assert_eq!(prepared, [Some((true, vec!["postcss.mjs".to_string()]))]);
}

#[test]
fn a_preparation_names_each_distinct_postcss_module_of_the_parts_once_in_order() {
    let calls = Arc::new(Mutex::new(Vec::new()));
    let base = base(&serve_head(calls.clone()));
    let part = |dir: &str, postcss: &str| PartConfig {
        dir: Some(dir.into()),
        postcss: Some(postcss.into()),
        ..PartConfig::from_flat(&Config::default())
    };
    let mut config = config(true);
    config.input = Config {
        parts: Some(vec![
            part("first", "postcss.mjs"),
            part("second", "postcss.mjs"),
            part("third", "../first/postcss.mjs"),
        ]),
        ..Default::default()
    };
    config.modules = ResolvedModules {
        renderers: vec![Some("renderer.ts".into()), None, None],
        postcss_modules: ["first", "second", "first"]
            .map(|dir| Some(format!("{dir}/postcss.mjs")))
            .into(),
        ..ResolvedModules::default()
    };
    let modules: Vec<_> = preparations(&base, &calls, &config)
        .into_iter()
        .map(|preparation| preparation.map(|preparation| preparation.modules))
        .collect();
    assert_eq!(
        modules,
        [Some(vec![
            "first/postcss.mjs".to_string(),
            "second/postcss.mjs".to_string()
        ])]
    );
}

#[test]
fn a_base_graph_preparation_of_a_static_runtime_prepares_no_context() {
    let calls = Arc::new(Mutex::new(Vec::new()));
    let base = base(&head(calls.clone()));
    assert_eq!(preparations(&base, &calls, &config(true)), [None]);
}

#[test]
fn a_serve_head_that_holds_base_leases_keeps_its_preparation_result() {
    for (leased, expected) in [(false, true), (true, false)] {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let mut runtime = serve_head(calls.clone());
        if leased {
            runtime.base = Some(base_side());
        }
        let prepared: Vec<_> = preparations(&runtime, &calls, &config(true))
            .iter()
            .map(Option::is_some)
            .collect();
        assert_eq!(prepared, [expected], "leased={leased}");
    }
}
