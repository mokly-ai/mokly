//! An edit of an installed module publishes without a manual rebuild, wherever its package
//! root lies.

use std::fs;
use std::os::unix::fs::symlink;
use std::path::Path;
use std::time::SystemTime;

use super::support::{Serve, write};

/// A screen with no stylesheet, because the watch inputs of a Vite stylesheet can name the
/// modules too.
const SCREEN: &str = "import {defineScreen} from '@mokly/mokly'; import {label} from 'fixture-native/child'; export default defineScreen({title:'Home',description:'',props:{},render:()=><h1>{label}</h1>});";

/// Write a file that is older than Serve, so that only the later edit starts a rebuild.
fn installed(path: &Path, bytes: &str) {
    write(path, bytes);
    fs::OpenOptions::new()
        .write(true)
        .open(path)
        .unwrap()
        .set_modified(SystemTime::UNIX_EPOCH)
        .unwrap();
}

async fn child_edit_publishes(compiler: &str, external: bool) {
    let outside = tempfile::tempdir().unwrap();
    let mut serve = Serve::configured(SCREEN, &|root, _| {
        let modules = root.join("installed/node_modules");
        fs::create_dir(root.join("installed")).unwrap();
        installed(&root.join("installed/package.json"), "{}");
        if external {
            symlink(outside.path(), &modules).unwrap();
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
    })
    .await;
    serve.listening().await;
    let first = serve.ready(0, ">Before</h1>").await;

    write(
        &serve.path("installed/node_modules/fixture-native/child.mjs"),
        "export const label = 'After';",
    );
    serve
        .ready(first["revision"].as_u64().unwrap(), ">After</h1>")
        .await;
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
