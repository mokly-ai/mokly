//! A change of an installed module publishes with one rebuild and no manual one, wherever its
//! package root lies.

use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use mokly_test_support::durable_fixture::Owner;
use serde_json::{Value, json};
use tempfile::NamedTempFile;

use super::support::{Serve, get, write};

/// A screen with no stylesheet, because the watch inputs of a Vite stylesheet can name the
/// modules too.
const SCREEN: &str = "import {defineScreen} from '@mokly/mokly'; import {label} from 'fixture-native/child'; export default defineScreen({title:'Home',description:'',props:{},render:()=><h1>{label}</h1>});";

/// Write a file that is older than Serve, so that only the later edit starts a rebuild.
pub(super) fn installed(path: &Path, bytes: &str) {
    write(path, bytes);
    fs::OpenOptions::new()
        .write(true)
        .open(path)
        .unwrap()
        .set_modified(SystemTime::UNIX_EPOCH)
        .unwrap();
}

/// Put the complete file in place with one rename, so that the watcher sees one change.
fn replace(path: &Path, bytes: &str) {
    let staged = NamedTempFile::new().unwrap();
    write(staged.path(), bytes);
    staged.persist(path).unwrap();
}

/// The number of rebuilds when none waits or runs and each view has its first render. Serve
/// takes the changes of its start before its first answer, and a finished rebuild whose
/// changes queued one more is never settled. So an extra rebuild always counts here.
pub(super) async fn rebuilds(serve: &Serve) -> u64 {
    tokio::time::timeout(Duration::from_secs(30), async {
        loop {
            let state = get(&serve.host, "/mokly-viewer/build.json").await;
            let state: Value = serde_json::from_str(&state).unwrap();
            let rebuild = &state["rebuild"];
            let queued = matches!(rebuild["state"].as_str(), Some("waiting" | "running"));
            if !queued && state["pendingViews"] == json!([]) {
                return rebuild["number"].as_u64().unwrap_or(0);
            }
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap()
}

/// Start Serve with a package that is older than Serve. `outside` holds an external package
/// root. `prepare` gets the project, the sidecar package, and the package folder.
async fn start(
    compiler: &str,
    outside: Option<&Path>,
    prepare: &dyn Fn(&Path, &Path, &Path),
) -> Serve {
    let mut serve = Serve::configured(SCREEN, &|root, sidecar| {
        let modules = root.join("installed/node_modules");
        fs::create_dir(root.join("installed")).unwrap();
        installed(&root.join("installed/package.json"), "{}");
        if let Some(outside) = outside {
            symlink(outside, &modules).unwrap();
        }
        let package = modules.join("fixture-native");
        fs::create_dir_all(&package).unwrap();
        installed(
            &package.join("package.json"),
            r#"{"name":"fixture-native","exports":{"./child":"./child.mjs"}}"#,
        );
        installed(&package.join("child.mjs"), "export const label = 'Before';");
        write(
            &root.join("mokly.config.json"),
            &format!(
                r#"{{"compiler":"{compiler}","moduleResolution":{{"packageRoots":["installed"]}}}}"#
            ),
        );
        prepare(root, sidecar, &package);
    })
    .await;
    serve.listening().await;
    serve
}

/// A normal start needs no rebuild, and each edit needs one.
async fn child_edit_publishes(compiler: &str, external: bool) {
    let outside = tempfile::tempdir().unwrap();
    let outside = external.then(|| outside.path());
    let mut serve = start(compiler, outside, &|_, _, _| {}).await;
    let mut index = serve.ready(0, ">Before</h1>").await;
    assert_eq!(rebuilds(&serve).await, 0);
    let child = serve.path("installed/node_modules/fixture-native/child.mjs");
    for (count, label) in [(1, "After"), (2, "Again")] {
        replace(&child, &format!("export const label = '{label}';"));
        index = serve
            .ready(
                index["revision"].as_u64().unwrap(),
                &format!(">{label}</h1>"),
            )
            .await;
        assert_eq!(rebuilds(&serve).await, count);
    }
    serve.stop().await;
}

#[tokio::test]
async fn external_package_module_edit_publishes_the_new_view() {
    child_edit_publishes("mokly", true).await;
}

#[tokio::test]
async fn vite_package_root_module_edit_publishes_the_new_view() {
    child_edit_publishes("vite", false).await;
}

#[tokio::test]
async fn vite_external_package_module_edit_publishes_the_new_view() {
    child_edit_publishes("vite", true).await;
}

/// Move `next` to `target` after the sidecar read its inputs and before the core gets the first
/// reply that has the field `reply`.
pub(super) fn install_before_the_core_gets(
    reply: &str,
    sidecar: &Path,
    next: &Path,
    target: &Path,
) {
    let entry = sidecar.join("dist/sidecar.js");
    let code = fs::read_to_string(&entry).unwrap();
    let install = format!(
        "const fs=await import('node:fs'); let installed=false; const deliver=process.stdout.write.bind(process.stdout); process.stdout.write=(chunk,...args)=>{{if(!installed&&String(chunk).includes({reply:?})){{installed=true; fs.renameSync({next:?},{target:?});}} return deliver(chunk,...args);}};",
    );
    write(&entry, &format!("{install}{code}"));
}

/// The sidecar read `./value` in a package directory that no watcher observed yet. `replacement`
/// gets the root and the package, prepares a change with an old modification time, and gives the
/// path to move and its target.
pub(super) async fn an_install_during_the_first_preparation_publishes(
    replacement: &dyn Fn(&Path, &Path) -> (PathBuf, PathBuf),
) {
    let outside = tempfile::tempdir().unwrap();
    let mut serve = start("mokly", Some(outside.path()), &|root, sidecar, package| {
        installed(&package.join("index.js"), "export {label} from './value';");
        installed(&package.join("value.js"), "export const label = 'Before';");
        installed(
            &package.join("package.json"),
            r#"{"name":"fixture-native","exports":{"./child":"./index.js"}}"#,
        );
        let (next, target) = replacement(root, package);
        install_before_the_core_gets("metadataDirectories", sidecar, &next, &target);
    })
    .await;
    serve.ready(0, ">After</h1>").await;
    assert_eq!(rebuilds(&serve).await, 1);
    serve.stop().await;
}

/// A preferred file appears in the directory.
#[tokio::test]
async fn a_module_installed_during_the_first_preparation_publishes_with_one_rebuild() {
    an_install_during_the_first_preparation_publishes(&|root, package| {
        installed(&root.join("next.ts"), "export const label = 'After';");
        (root.join("next.ts"), package.join("value.ts"))
    })
    .await;
}

#[tokio::test]
async fn a_module_that_became_a_link_before_its_mapping_publishes_with_one_rebuild() {
    an_install_during_the_first_preparation_publishes(&|root, package| {
        let store = package.join("next");
        fs::create_dir(&store).unwrap();
        installed(&store.join("value.js"), "export const label = 'After';");
        symlink("next/value.js", root.join("link")).unwrap();
        (root.join("link"), package.join("value.js"))
    })
    .await;
}

/// A screen that imports `lib/values/label.ts`. No watcher observes `lib`, so it reports no
/// change of `values`.
const VALUES_SCREEN: &str = "import {defineScreen} from '@mokly/mokly'; import {label} from '../lib/values/label'; export default defineScreen({title:'Home',description:'',props:{},render:()=><h1>{label}</h1>});";

/// Write the module of `VALUES_SCREEN`, and give its replacement and its path.
fn staged_label(root: &Path) -> (PathBuf, PathBuf) {
    let (next, target) = (
        root.join("lib/staged/next"),
        root.join("lib/values/label.ts"),
    );
    for file in [&next, &target] {
        fs::create_dir_all(file.parent().unwrap()).unwrap();
    }
    installed(&next, "export const label = 'After';");
    installed(&target, "export const label = 'Before';");
    (next, target)
}

#[tokio::test]
async fn a_vite_module_replaced_before_its_mapping_publishes_with_one_rebuild() {
    let mut serve = Serve::configured(VALUES_SCREEN, &|root, sidecar| {
        let (next, target) = staged_label(root);
        write(&root.join("mokly.config.json"), r#"{"compiler":"vite"}"#);
        install_before_the_core_gets("metadataDirectories", sidecar, &next, &target);
    })
    .await;
    serve.listening().await;
    serve.ready(0, ">After</h1>").await;
    assert_eq!(rebuilds(&serve).await, 1);
    serve.stop().await;
}

#[tokio::test]
async fn a_module_replaced_before_the_mapping_of_a_warm_start_publishes_with_one_rebuild() {
    let configure = |root: &Path, _: &Path| {
        staged_label(root);
    };
    let mut cold = Serve::durable(Owner::ServeModuleRestart, VALUES_SCREEN, &configure).await;
    cold.listening().await;
    cold.ready(0, ">Before</h1>").await;
    cold.stop().await;
    install_before_the_core_gets(
        "restoredGeneration",
        &cold.path(".fixture-sidecar"),
        &cold.path("lib/staged/next"),
        &cold.path("lib/values/label.ts"),
    );
    let mut warm = cold.relaunch(&[]);
    warm.listening().await;
    warm.ready(0, ">After</h1>").await;
    assert_eq!(rebuilds(&warm).await, 1);
    warm.stop().await;
}

/// Vite looked for the folder `lib/palette` before the package `palette`, and no other input
/// lies below that folder.
#[tokio::test]
async fn a_folder_moved_to_an_absent_lookup_directory_publishes_with_one_rebuild() {
    let outside = tempfile::tempdir().unwrap();
    let mut serve = Serve::configured(
        "import {defineScreen} from '@mokly/mokly'; import theme from '../lib/theme.css?inline'; export default defineScreen({title:'Home',description:'',props:{},render:()=><h1>{theme.includes('maroon')?'After':'Before'}</h1>});",
        &|root, _| {
            for (path, bytes) in [
                ("package.json", "{}"),
                ("lib/theme.css", "@import 'palette/colors.css';"),
                (
                    "lib/node_modules/palette/package.json",
                    r#"{"name":"palette","version":"1.0.0"}"#,
                ),
                (
                    "lib/node_modules/palette/colors.css",
                    ".palette { color: teal }",
                ),
            ] {
                let path = root.join(path);
                fs::create_dir_all(path.parent().unwrap()).unwrap();
                installed(&path, bytes);
            }
            write(&root.join("mokly.config.json"), r#"{"compiler":"vite"}"#);
        },
    )
    .await;
    serve.listening().await;
    let first = serve.ready(0, ">Before</h1>").await;
    let next = outside.path().join("next");
    fs::create_dir(&next).unwrap();
    installed(&next.join("colors.css"), ".palette { color: maroon }");
    fs::rename(next, serve.path("lib/palette")).unwrap();
    serve
        .ready(first["revision"].as_u64().unwrap(), ">After</h1>")
        .await;
    assert_eq!(rebuilds(&serve).await, 1);
    serve.stop().await;
}
