//! Storybook link refreshes preserve retained JavaScript generations.

use std::sync::Arc;
use std::thread;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Code;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::error::{CatalogueError, Result};
use mokly_catalogue::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::modules::scoped_name;
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_sidecar::methods::Call;

use super::support::Consumer;

const MAIN: &str = ".storybook/main.ts";

fn linked_consumer() -> Consumer {
    let consumer = Consumer::single();
    consumer.replace(
        "mokly.config.json",
        r#""roots": [{ "dir": "specs" }],"#,
        r#""roots": [{ "dir": "specs" }], "storybook": { "config": ".storybook", "url": "https://example.com/" },"#,
    );
    consumer.write(
        MAIN,
        "export default { stories: [{ directory: '../specs', titlePrefix: 'Published' }] };",
    );
    consumer.replace(
        "library/chip.tsx",
        "styles.chip",
        "styles.chip ?? styles.replacement",
    );
    consumer
}

fn prepare(consumer: &Consumer) -> Result<(ResolvedConfig, PreparedCatalogue)> {
    let mut config = consumer.config();
    consumer.runtime.expand_storybook_roots(&mut config)?;
    let builder: &dyn CatalogueBuilder = &Builder {
        tree: Arc::new(WorkingTree),
        discovery: Arc::new(Discoverer {
            tree: Arc::new(WorkingTree),
        }),
        definitions: consumer.runtime.clone(),
    };
    let prepared = builder.prepare(&config, None)?;
    Ok((config, prepared))
}

fn build(consumer: &Consumer) -> (String, Arc<dyn RenderGeneration>) {
    let (config, prepared) = prepare(consumer).unwrap();
    let id = prepared.javascript.generation.as_ref().unwrap().id.clone();
    let factory: &dyn GraphFactory = consumer.runtime.as_ref();
    let graph = factory
        .create(&config)
        .unwrap()
        .prepare(config, prepared, None)
        .unwrap();
    (id, graph)
}

fn assert_chip_class(graph: &dyn RenderGeneration, local: &str) {
    let rendered = graph.render("components/chip/index.mobile.html").unwrap();
    let html = String::from_utf8_lossy(&rendered.bytes);
    let class = scoped_name("library/chip.module.css", local);
    assert!(
        html.contains(&format!("<button class=\"{class}\">")),
        "expected {class} in {html}"
    );
}

#[test]
fn a_rejected_storybook_link_refresh_preserves_the_live_class_maps() {
    let consumer = linked_consumer();
    let document = "specs/guide.md";
    let guide = "# Guide\n";
    consumer.write(document, guide);
    let (original_id, original) = build(&consumer);
    let calls_before_refresh = consumer.pool.calls.lock().unwrap().len();

    consumer.replace(MAIN, "'Published'", "'Updated'");
    consumer.write(document, "---\ntitle: Guide\n");
    for attempt in ["first refresh", "refresh after the candidate dropped"] {
        let Err(CatalogueError::Invalid { issues, .. }) = prepare(&consumer) else {
            panic!("{attempt} must fail catalogue validation");
        };
        assert_eq!(
            issues.iter().map(|issue| issue.code).collect::<Vec<_>>(),
            [Code::DocumentFrontMatter],
            "{attempt}",
        );
    }
    {
        let calls = consumer.pool.calls.lock().unwrap();
        let descriptions: Vec<_> = calls[calls_before_refresh..]
            .iter()
            .filter_map(|call| match call {
                Call::Describe(params) => Some((
                    params.generation.as_str(),
                    params.storybook_entries[".storybook"][0]
                        .title_prefix
                        .as_str(),
                )),
                _ => None,
            })
            .collect();
        assert_eq!(descriptions, [(original_id.as_str(), "Updated"); 2]);
    }

    consumer.write(document, guide);
    consumer.write(
        "tokens.json",
        r#"{"color":"blue","className":"replacement"}"#,
    );
    let (current_id, current) = build(&consumer);
    let installations: Vec<_> = consumer
        .pool
        .calls
        .lock()
        .unwrap()
        .iter()
        .filter_map(|call| match call {
            Call::CssModules(params) => Some(params.generation.clone()),
            _ => None,
        })
        .collect();
    assert_ne!(
        original_id, current_id,
        "class maps installed for {installations:?}"
    );
    assert_eq!(installations, [original_id, current_id]);
    assert_chip_class(original.as_ref(), "chip");
    assert_chip_class(current.as_ref(), "replacement");
}

#[test]
fn a_storybook_refresh_during_final_release_evaluates_with_its_own_class_maps() {
    let consumer = linked_consumer();
    let (original_id, original) = build(&consumer);
    assert_chip_class(original.as_ref(), "chip");

    consumer.replace(MAIN, "'Published'", "'Updated'");
    consumer.write(
        "tokens.json",
        r#"{"color":"blue","className":"replacement"}"#,
    );
    let current_id = thread::scope(|scope| {
        let (releasing, finish) = consumer.pool.hold_next_generation_release();
        scope.spawn(move || drop(original));
        assert_eq!(releasing.recv().unwrap(), original_id);
        let (id, current) = build(&consumer);
        assert_chip_class(current.as_ref(), "replacement");
        finish.send(()).unwrap();
        id
    });

    let calls = consumer.pool.calls.lock().unwrap();
    let evaluation_keys: Vec<_> = calls
        .iter()
        .filter_map(|call| match call {
            Call::Bundle(request) => request.params.evaluation.as_deref(),
            _ => None,
        })
        .collect();
    assert_eq!(evaluation_keys.len(), 3, "{evaluation_keys:?}");
    assert_eq!(evaluation_keys[0], evaluation_keys[1]);
    assert_ne!(evaluation_keys[1], evaluation_keys[2]);
    let installations: Vec<_> = calls
        .iter()
        .filter_map(|call| match call {
            Call::CssModules(params) => Some(params.generation.as_str()),
            _ => None,
        })
        .collect();
    assert_ne!(original_id, current_id);
    assert_eq!(installations, [original_id, current_id]);
}
