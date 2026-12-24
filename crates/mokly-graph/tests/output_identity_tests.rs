//! Working-tree and output identities share a spelling for private-tree exclusion.

use std::collections::BTreeMap;
use std::fs;
use std::sync::Arc;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_graph::policy::{FilePolicy, PublicPolicy};
use mokly_graph::public_denial::PublicDenial;
use mokly_source_interface::tree::SourceTree;
use tempfile::TempDir;

#[test]
fn the_projected_output_stays_private_under_the_loaded_repository_identity() {
    let temporary = TempDir::new().unwrap();
    fs::write(temporary.path().join("mokly.config.json"), "{}").unwrap();
    fs::create_dir(temporary.path().join("specs")).unwrap();
    fs::create_dir(temporary.path().join("site")).unwrap();
    fs::write(temporary.path().join("site/logo.svg"), "<svg/>").unwrap();
    let tree: Arc<dyn SourceTree> = Arc::new(WorkingTree);
    let config = Loader { tree: tree.clone() }
        .load(temporary.path(), None)
        .unwrap();
    let output = tree
        .project(&temporary.path().join("site"))
        .unwrap()
        .unwrap()
        .identity;
    let policy: &dyn PublicPolicy =
        &FilePolicy::new(tree, &config, &[], BTreeMap::new(), Some(&output)).unwrap();
    assert!(matches!(
        policy.check("site/logo.svg"),
        Err(PublicDenial::Private)
    ));
}

#[cfg(unix)]
#[test]
fn output_through_a_repository_alias_stays_private() {
    let temporary = TempDir::new().unwrap();
    let root = temporary.path().join("real");
    fs::create_dir_all(root.join("specs")).unwrap();
    fs::create_dir(root.join("site")).unwrap();
    fs::write(root.join("mokly.config.json"), "{}").unwrap();
    fs::write(root.join("site/logo.svg"), "<svg/>").unwrap();
    let alias = temporary.path().join("alias");
    std::os::unix::fs::symlink(&root, &alias).unwrap();
    let tree: Arc<dyn SourceTree> = Arc::new(WorkingTree);
    let config = Loader { tree: tree.clone() }.load(&alias, None).unwrap();
    let policy = FilePolicy::new(
        tree,
        &config,
        &[],
        BTreeMap::new(),
        Some(&alias.join("site")),
    )
    .unwrap();
    assert_eq!(
        policy.check("site/logo.svg").unwrap_err(),
        PublicDenial::Private
    );
    assert_eq!(
        policy.recheck("site/logo.svg").unwrap_err(),
        PublicDenial::Private
    );
}

#[cfg(unix)]
#[test]
fn the_target_of_a_source_listed_only_as_a_link_stays_private() {
    let temporary = TempDir::new().unwrap();
    let root = temporary.path();
    fs::create_dir_all(root.join("specs")).unwrap();
    fs::create_dir(root.join("data")).unwrap();
    fs::write(root.join("mokly.config.json"), "{}").unwrap();
    fs::write(root.join("data/tokens.json"), "{}").unwrap();
    fs::write(root.join("data/public.json"), "{}").unwrap();
    std::os::unix::fs::symlink(root.join("data/tokens.json"), root.join("tokens.json")).unwrap();
    let tree: Arc<dyn SourceTree> = Arc::new(WorkingTree);
    let config = Loader { tree: tree.clone() }.load(root, None).unwrap();
    let policy = FilePolicy::new(
        tree,
        &config,
        &["tokens.json".into()],
        BTreeMap::new(),
        None,
    )
    .unwrap();
    for path in ["tokens.json", "data/tokens.json"] {
        assert_eq!(policy.check(path).unwrap_err(), PublicDenial::Listed);
        assert_eq!(policy.recheck(path).unwrap_err(), PublicDenial::Listed);
    }
    assert_eq!(
        policy.check("data/public.json").unwrap().path,
        "data/public.json"
    );
}
