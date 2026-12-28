//! The states that the sidecar gives equal the native states on each platform, and a module that
//! has another state at the mapping counts as changed.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder};
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_render::runtime::Runtime;
use mokly_sidecar::methods::BundleCapture;
use mokly_source_interface::read_states::{FileState, FileStates, FileStatesMock, ReadStates};
use unimock::{MockFn, Unimock, matching};

use super::support::Consumer;

const MODULE: &str = "app/specs/label.ts";

/// Prepare with a new record, and give the recorded files that do not have their recorded state.
/// Every file has its native state, except that `replaced` says that the module has another one.
fn prepare(
    consumer: &Consumer,
    runtime: &Runtime,
    replaced: bool,
) -> (JavaScriptGeneration, Vec<PathBuf>) {
    let files = Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                if replaced && path.ends_with(MODULE) {
                    return Ok(Some(FileState::new("0:0", 0, 0)));
                }
                WorkingTree.state(path)
            })),
    );
    let states = Arc::new(ReadStates::new(Arc::new(files)));
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader
        .load(consumer.root(), Some(Path::new("app/mokly.config.json")))
        .unwrap();
    let builder: &dyn CatalogueBuilder = &Builder {
        tree: Arc::new(WorkingTree),
        discovery: Arc::new(Discoverer {
            tree: Arc::new(WorkingTree),
        }),
        definitions: Arc::new(runtime.clone().with_read_states(states.clone())),
    };
    let prepared = builder.prepare(&config, None).unwrap();
    let generation = prepared.javascript.generation.unwrap();
    let files = &generation.resolution_files;
    assert!(files.contains(MODULE), "{files:?}");
    let changed = files
        .iter()
        .map(|file| config.repo_root.join(file))
        .filter(|file| states.changed(file))
        .collect();
    (generation, changed)
}

#[test]
fn only_a_module_that_differs_from_its_sidecar_read_changed() {
    for compiler in ["mokly", "vite"] {
        let consumer = Consumer::single();
        consumer.write(
            "app/mokly.config.json",
            &format!(r#"{{"repoRoot":"..","compiler":"{compiler}","roots":[{{"dir":"specs"}}]}}"#),
        );
        consumer.write(MODULE, "export const label = 'Label';");
        consumer.write(
            "app/specs/home.mockup.tsx",
            r"import {defineScreen} from '@mokly/mokly';
            import {label} from './label';
            export default defineScreen({title:'Home',description:'',props:{},
              render:()=><p>{label}</p>});",
        );
        let mut runtime = (*consumer.runtime).clone().with_stylesheet_watching();
        runtime.bundle_capture = BundleCapture::ServeEdit;
        let none = Vec::<PathBuf>::new();
        let (_first, changed) = prepare(&consumer, &runtime, false);
        assert_eq!(changed, none, "{compiler}: the states of both sides agree");
        consumer.write(MODULE, "export const label = 'Other';");
        let (_second, changed) = prepare(&consumer, &runtime, true);
        assert_eq!(changed, [consumer.repository().join(MODULE)], "{compiler}");
        let (_reused, changed) = prepare(&consumer, &runtime, true);
        assert_eq!(
            changed, none,
            "{compiler}: the core checked the retained bundle itself"
        );
    }
}
