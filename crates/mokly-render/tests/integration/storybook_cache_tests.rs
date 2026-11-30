//! Storybook link refreshes preserve retained JavaScript generations.

use std::sync::Arc;

use mokly_catalogue::diagnostic::Code;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::modules::scoped_name;
use mokly_graph::types::GraphFactory;
use mokly_sidecar::methods::Call;

use super::support::Consumer;

#[test]
fn a_rejected_storybook_link_refresh_preserves_the_live_class_maps() {
    let consumer = Consumer::single();
    consumer.replace(
        "mokly.config.json",
        r#"{ "dir": "specs" }"#,
        r#"{ "dir": "specs", "storybook": { "config": ".storybook", "url": "https://example.com/" } }"#,
    );
    let main = ".storybook/main.ts";
    let document = "specs/guide.md";
    let guide = "# Guide\n";
    consumer.write(
        main,
        "export default { stories: [{ directory: '../specs', titlePrefix: 'Published' }] };",
    );
    consumer.write(document, guide);
    consumer.replace(
        "library/chip.tsx",
        "styles.chip",
        "styles.chip ?? styles.replacement",
    );
    let builder: &dyn CatalogueBuilder = &Builder {
        tree: Arc::new(WorkingTree),
        discovery: Arc::new(Discoverer {
            tree: Arc::new(WorkingTree),
        }),
        definitions: consumer.runtime.clone(),
    };
    let prepare = || {
        let mut config = consumer.config();
        consumer
            .runtime
            .expand_storybook_roots(&mut config)
            .unwrap();
        builder
            .prepare(&config, None)
            .map(|prepared| (config, prepared))
    };
    let factory: &dyn GraphFactory = consumer.runtime.as_ref();
    let (config, prepared) = prepare().unwrap();
    let original_id = prepared.javascript.generation.as_ref().unwrap().id.clone();
    let original = factory
        .create(&config)
        .unwrap()
        .prepare(config, prepared, None)
        .unwrap();
    let calls_before_refresh = consumer.pool.calls.lock().unwrap().len();

    consumer.replace(main, "'Published'", "'Updated'");
    consumer.write(document, "---\ntitle: Guide\n");
    for attempt in ["first refresh", "refresh after the candidate dropped"] {
        let Err(CatalogueError::Invalid { issues, .. }) = prepare() else {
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
    let (config, prepared) = prepare().unwrap();
    let current_id = prepared.javascript.generation.as_ref().unwrap().id.clone();
    let current = factory
        .create(&config)
        .unwrap()
        .prepare(config, prepared, None)
        .unwrap();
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
    for (graph, local) in [(original, "chip"), (current, "replacement")] {
        let rendered = graph.render("components/chip/index.mobile.html").unwrap();
        let html = String::from_utf8_lossy(&rendered.bytes);
        let class = scoped_name("library/chip.module.css", local);
        assert!(
            html.contains(&format!("<button class=\"{class}\">")),
            "{html}"
        );
    }
}
