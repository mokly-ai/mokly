//! Static capture rechecks all observations of Storybook configuration.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_catalogue::config_parts::PartConfig;
use mokly_catalogue::config_types::{Config, StorybookConfig};
use mokly_catalogue::storybook_roots::{
    self, StorybookEntry, StorybookInputs, StorybookReaderMock, StorybookStories,
};
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::tree::SourceTreeMock;
use unimock::{MockFn, Unimock, matching};

use crate::error::Error;
use crate::fingerprint::{CapturedTree, InputTree};

use super::{config, node};

#[test]
fn an_absent_main_candidate_is_rechecked_before_static_output() {
    let candidate = Path::new("/repo/.storybook/main.js");
    let appeared = Arc::new(AtomicBool::new(false));
    let present = appeared.clone();
    let live = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                if path == candidate && !present.load(Ordering::Relaxed) {
                    Ok(None)
                } else {
                    Ok(Some(node(path)))
                }
            })),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers(&|_, _| Ok(Vec::new())),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("digest".into())),
    )));
    let reader = Unimock::new(
        StorybookReaderMock::read
            .some_call(matching!(_))
            .returns(Ok(StorybookStories {
                main: ".storybook/main.ts".into(),
                entries: vec![StorybookEntry {
                    directory: "specs".into(),
                    files: "*.stories.tsx".into(),
                    ..Default::default()
                }],
                inputs: storybook_inputs(
                    ".storybook/main.ts",
                    "digest",
                    Some(".storybook/main.js"),
                ),
                dependency_directories: Vec::new(),
            })),
    );
    let mut config = config();
    config.roots[0].input.dir.clear();
    storybook_roots::expand(&mut config, live.as_ref(), &reader).unwrap();

    let tree = CapturedTree::new(live.clone());
    tree.begin(&config, &[]).unwrap();
    tree.verify().unwrap();
    appeared.store(true, Ordering::Relaxed);
    assert!(matches!(tree.verify(), Err(Error::InputsChanged { path }) if path == candidate));
    let later = CapturedTree::new(live);
    assert!(
        matches!(later.begin(&config, &[]), Err(Error::InputsChanged { path }) if path == candidate)
    );
}

#[test]
fn conflicting_storybook_folder_reads_stop_static_capture() {
    let live = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(node(path)))),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("new".into())),
    )));
    let mut config = config();
    config.roots[0].input.dir.clear();
    let part = |folder: &str| PartConfig {
        roots: Some(vec![config.roots[0].input.clone()]),
        storybook: Some(StorybookConfig::Folder(folder.into())),
        ..PartConfig::from_flat(&Config::default())
    };
    config.input.parts = Some(vec![part("first"), part("second")]);
    let second = config.roots[0].clone();
    config.roots.push(second);
    let stories = |folder: &str, digest: &str| StorybookStories {
        main: format!("{folder}/main.ts"),
        entries: vec![StorybookEntry {
            directory: "specs".into(),
            files: format!("{folder}.stories.tsx"),
            ..Default::default()
        }],
        inputs: storybook_inputs("shared.txt", digest, None),
        dependency_directories: Vec::new(),
    };
    let reader = Unimock::new((
        StorybookReaderMock::read
            .some_call(matching!(_, "first", true))
            .returns(Ok(stories("first", "old"))),
        StorybookReaderMock::read
            .some_call(matching!(_, "second", true))
            .returns(Ok(stories("second", "new"))),
    ));
    storybook_roots::expand(&mut config, live.as_ref(), &reader).unwrap();
    let tree = CapturedTree::new(live);
    assert!(matches!(
        tree.begin(&config, &[]),
        Err(Error::InputsChanged { path }) if path == Path::new("/repo/shared.txt")
    ));
}

#[test]
fn only_a_link_only_read_accepts_a_target_outside_the_repository() {
    let main = Path::new("/repo/.storybook/main.js");
    let outside = Path::new("/elsewhere/main.js");
    let edited = Arc::new(AtomicBool::new(false));
    let edit = edited.clone();
    let live = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let mut node = node(path);
                if path == Path::new("/repo/.storybook/main.js") {
                    node.identity = "/elsewhere/main.js".into();
                }
                Ok(Some(node))
            }),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers(&|_, _| Ok(Vec::new())),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let changed = path == outside && edit.load(Ordering::Relaxed);
                Ok(if changed { "edited" } else { "digest" }.into())
            })),
    )));
    let expanded =
        |dir: &str| {
            let reader = Unimock::new(StorybookReaderMock::read.some_call(matching!(_)).returns(
                Ok(StorybookStories {
                    main: ".storybook/main.js".into(),
                    entries: vec![StorybookEntry {
                        directory: "specs".into(),
                        files: "*.stories.tsx".into(),
                        ..Default::default()
                    }],
                    inputs: storybook_inputs(".storybook/main.js", "digest", None),
                    dependency_directories: Vec::new(),
                }),
            ));
            let mut config = config();
            config.input.storybook = Some(StorybookConfig::Options {
                config: ".storybook".into(),
                url: Some("https://example.com/".into()),
            });
            config.roots[0].input.dir = dir.into();
            storybook_roots::expand(&mut config, live.as_ref(), &reader).unwrap();
            config
        };

    let required = CapturedTree::new(live.clone());
    assert!(matches!(
        required.begin(&expanded(""), &[]),
        Err(Error::InputsChanged { path }) if path == main
    ));

    let link_only = CapturedTree::new(live.clone());
    link_only.begin(&expanded("specs"), &[]).unwrap();
    link_only.verify().unwrap();
    assert!(link_only.captured_digest(outside).is_err());
    edited.store(true, Ordering::Relaxed);
    assert!(matches!(
        link_only.verify(),
        Err(Error::InputsChanged { path }) if path == main
    ));
}

fn storybook_inputs(path: &str, digest: &str, absent: Option<&str>) -> StorybookInputs {
    let mut inputs = StorybookInputs::default();
    inputs
        .versions
        .insert(path.into(), ReadBaseline::ObservedWholeFile(digest.into()));
    inputs.absent.extend(absent.map(str::to_owned));
    inputs
}
