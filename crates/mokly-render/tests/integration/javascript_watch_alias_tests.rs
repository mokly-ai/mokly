//! JavaScript watch inputs name every authored alias and the real file of each selected
//! dependency root.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Arc;
use std::{fs, io};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder};
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_render::runtime::Runtime;
use mokly_sidecar::methods::{BundleCapture, Call};
use mokly_sidecar::operations::Operation;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::support::{Consumer, link_directory, workspace};

/// A configuration in `app` whose two ancestor `node_modules` name the workspace
/// installation, outside the repository. Two package roots name `install-two`.
fn consumer(compiler: &str) -> Consumer {
    let mut consumer = Consumer::single();
    consumer.runtime = Arc::new((*consumer.runtime).clone().with_stylesheet_watching());
    consumer.write(
        "app/mokly.config.json",
        &format!(
            r#"{{
              "repoRoot":"..",
              "compiler":"{compiler}",
              "roots":[{{"dir":"specs"}}],
              "moduleResolution":{{"packageRoots":["../vendor-a","../vendor-b"]}}
            }}"#
        ),
    );
    consumer.write(
        "app/specs/home.mockup.tsx",
        r#"import {defineScreen} from '@mokly/mokly';
        import {label} from 'fixture-native/child';
        export default defineScreen({title:'Home',description:'',props:{},
          render:()=><p>{label}</p>});"#,
    );
    consumer.write(
        "install-two/fixture-native/package.json",
        r#"{"name":"fixture-native","exports":{"./child":"./child.mjs"}}"#,
    );
    consumer.write(
        "install-two/fixture-native/child.mjs",
        "export const label = 'Child';",
    );
    link_directory(
        &workspace().join("node_modules"),
        &consumer.root().join("app/node_modules"),
    );
    for alias in ["vendor-a", "vendor-b"] {
        consumer.write(&format!("{alias}/package.json"), "{}");
        link_directory(
            &consumer.root().join("install-two"),
            &consumer.root().join(alias).join("node_modules"),
        );
    }
    consumer
}

fn generation(consumer: &Consumer) -> JavaScriptGeneration {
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
        definitions: consumer.runtime.clone(),
    };
    let prepared = builder.prepare(&config, None).unwrap();
    prepared.javascript.generation.unwrap()
}

/// Two deliveries of one catalogue name the same real files and every alias of them.
fn two_deliveries(consumer: &Consumer) -> [JavaScriptGeneration; 2] {
    let installation = workspace().join("node_modules");
    let react = installation
        .join("react/package.json")
        .to_string_lossy()
        .replace('\\', "/");
    let deliveries = [generation(consumer), generation(consumer)];
    for delivery in &deliveries {
        let files = &delivery.resolution_files;
        for expected in [
            "vendor-a/node_modules",
            "vendor-b/node_modules",
            "install-two",
        ] {
            for name in ["child.mjs", "package.json"] {
                let expected = format!("{expected}/fixture-native/{name}");
                assert!(files.contains(&expected), "missing {expected}: {files:?}");
            }
            let directory = format!("{expected}/fixture-native");
            assert_eq!(
                delivery.resolution_directories.get(&directory),
                Some(&BTreeSet::from(["child.mjs".into(), "package.json".into()])),
                "{directory}"
            );
        }
        for expected in [
            "app/node_modules/react/package.json",
            "node_modules/react/package.json",
            &react,
        ] {
            assert!(files.contains(expected), "missing {expected}: {files:?}");
        }
        let logical: Vec<_> = files
            .iter()
            .chain(delivery.resolution_directories.keys())
            .chain(delivery.resolution_roots.keys())
            .filter(|path| path.contains(".mokly-roots"))
            .collect();
        assert_eq!(logical, Vec::<&String>::new());
        for (path, root) in [
            (react.as_str(), installation.clone()),
            (
                "install-two/fixture-native",
                consumer.repository().join("install-two"),
            ),
            (
                "install-two/fixture-native/child.mjs",
                consumer.repository().join("install-two"),
            ),
        ] {
            assert_eq!(delivery.resolution_roots.get(path), Some(&root), "{path}");
        }
        let installed = consumer.repository().join("install-two/fixture-native");
        for (path, target) in [
            (
                "vendor-a/node_modules/fixture-native",
                Some(installed.clone()),
            ),
            ("install-two/fixture-native", Some(installed.clone())),
            (
                "vendor-a/node_modules/fixture-native/child.mjs",
                Some(installed.join("child.mjs")),
            ),
            (
                "install-two/fixture-native/child.mjs",
                Some(installed.join("child.mjs")),
            ),
            ("app/specs/package.json", None),
        ] {
            assert_eq!(
                delivery.resolution_targets.get(path),
                Some(&target),
                "{path}"
            );
        }
    }
    let [first, second] = &deliveries;
    assert_eq!(first.resolution_files, second.resolution_files);
    assert_eq!(first.resolution_directories, second.resolution_directories);
    assert_eq!(first.resolution_roots, second.resolution_roots);
    assert_eq!(first.resolution_targets, second.resolution_targets);
    deliveries
}

#[test]
fn javascript_watch_inputs_keep_every_alias_and_real_file_on_compile_and_reuse() {
    let consumer = consumer("mokly");
    let [first, reused] = two_deliveries(&consumer);
    assert_eq!(reused.id, first.id);
    assert_eq!(consumer.processes.count(Operation::Esbuild), 1);
}

#[test]
fn vite_watch_inputs_keep_every_alias_and_real_file_on_each_delivery() {
    let mut consumer = consumer("vite");
    Arc::make_mut(&mut consumer.runtime).bundle_capture = BundleCapture::ServeEdit;
    let screen = fs::read_to_string(consumer.root().join("app/specs/home.mockup.tsx")).unwrap();
    consumer.write(
        "app/specs/home.mockup.tsx",
        &format!("import theme from './theme.css?inline';\n{screen}")
            .replace("<p>{label}</p>", "<p title={theme}>{label}</p>"),
    );
    consumer.write("app/specs/theme.css", "@import 'palette/colors.css';");
    consumer.write(
        "app/specs/palette",
        "A regular file, so the package supplies the import.",
    );
    consumer.write(
        "app/specs/node_modules/palette/package.json",
        r#"{"name":"palette","version":"1.0.0"}"#,
    );
    consumer.write(
        "app/specs/node_modules/palette/colors.css",
        ".palette { color: teal }",
    );
    let [first, reused] = two_deliveries(&consumer);
    let absent = "vendor-a/node_modules/react";
    for path in [absent, "app/specs/palette", "app/specs/palette/colors.css"] {
        assert_eq!(
            first.resolution_directories.get(path),
            Some(&BTreeSet::new()),
            "{path}: {:?}",
            first.resolution_directories.keys()
        );
    }
    assert_eq!(reused.id, first.id);
    let requests = consumer.pool.calls.lock().unwrap().clone();
    let bundles = |call: &&Call| matches!(call, Call::Bundle(_));
    assert_eq!(requests.iter().filter(bundles).count(), 1);

    consumer.write("install-two/react/package.json", r#"{"name":"react"}"#);
    let installed = generation(&consumer);
    assert_eq!(
        installed.resolution_directories.get(absent),
        Some(&BTreeSet::from(["package.json".into()]))
    );
}

#[test]
fn a_rejected_resolution_candidate_keeps_the_bundle_and_its_repair_watch_path() {
    const CANDIDATE: &str = "fixture-native/package.json";
    let mut consumer = consumer("mokly");
    let inventory = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                if path.ends_with(CANDIDATE) {
                    Err(SourceError::Io {
                        operation: "project",
                        path: path.into(),
                        source: io::Error::from(io::ErrorKind::PermissionDenied),
                    })
                } else {
                    WorkingTree.project(path)
                }
            }),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers(&|_, path| {
                let mut children = WorkingTree.children(path)?;
                children.retain(|child| !path.join(&child.name).ends_with(CANDIDATE));
                Ok(children)
            }),
    ));
    consumer.runtime = Arc::new(
        Runtime::new(
            Arc::new(inventory),
            Arc::new(WorkingTree),
            consumer.runtime.physical_inputs.clone(),
            consumer.pool.clone(),
            consumer.runtime.cache.clone(),
            consumer.runtime.workers.clone(),
            consumer.runtime.version.clone(),
            None,
        )
        .with_tree(Arc::new(WorkingTree))
        .with_stylesheet_watching(),
    );
    let generation = generation(&consumer);
    let files = generation.resolution_files;
    for root in [
        "vendor-a/node_modules",
        "vendor-b/node_modules",
        "install-two",
    ] {
        let path = format!("{root}/{CANDIDATE}");
        assert!(files.contains(&path), "missing {path}: {files:?}");
        assert_eq!(generation.resolution_targets.get(&path), None, "{path}");
    }
}
