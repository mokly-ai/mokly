//! A package stylesheet that an installer replaces while Serve prepares publishes with one rebuild,
//! although the new file keeps an old modification time.

use std::fs;
use std::os::unix::fs::symlink;
use std::path::Path;

use super::module_watch_tests::{install_before_the_core_gets, installed, rebuilds};
use super::support::{Serve, get, source, write};

const SCREEN: &str = "---\ntitle: Home\n---\n<p>Home</p>";

/// A PostCSS plugin gets the text of the package stylesheet after Mokly read it. It moves
/// `next` to `target` once.
fn install(next: &Path, target: &Path) -> String {
    format!(
        "import fs from 'node:fs';
export default {{plugins:[{{postcssPlugin:'install',Once(root){{
  if (root.toString().includes('--theme') && fs.existsSync({next:?}))
    fs.renameSync({next:?},{target:?});
}}}}]}};"
    )
}

/// `replacement` prepares the new version below the root, and gives the path to move and the
/// package path that it replaces.
async fn install_publishes(replacement: &'static dyn Fn(&Path) -> (&'static str, &'static str)) {
    let mut serve = Serve::configured("", &|root, _| {
        fs::remove_file(root.join("specs/home.mockup.tsx")).unwrap();
        fs::remove_file(root.join("node_modules")).unwrap();
        fs::create_dir(root.join("node_modules")).unwrap();
        for (version, value) in [("one", "before"), ("two", "after")] {
            let package = root.join("node_modules/.store").join(version);
            fs::create_dir_all(&package).unwrap();
            installed(
                &package.join("package.json"),
                r#"{"name":"fixture-theme","style":"./theme.css"}"#,
            );
            installed(
                &package.join("theme.css"),
                &format!(":root {{ --theme: {value} }}"),
            );
        }
        symlink(".store/one", root.join("node_modules/fixture-theme")).unwrap();
        let (next, target) = replacement(root);
        write(&root.join("specs/home.screen.html"), SCREEN);
        write(&root.join("theme.css"), "@import 'fixture-theme';");
        write(
            &root.join("postcss.mjs"),
            &install(&root.join(next), &root.join(target)),
        );
        write(
            &root.join("mokly.config.json"),
            r#"{"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["theme.css"]}]}"#,
        );
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    assert_eq!(rebuilds(&serve).await, 1);
    let css = get(&serve.host, "/static/mokly-generated/styles/theme.css").await;
    assert!(css.contains("--theme: after"), "{css}");
    serve.stop().await;
}

#[tokio::test]
async fn a_package_link_moved_during_the_first_preparation_publishes_with_one_rebuild() {
    install_publishes(&|root| {
        symlink(".store/two", root.join("node_modules/.next")).unwrap();
        ("node_modules/.next", "node_modules/fixture-theme")
    })
    .await;
}

#[tokio::test]
async fn a_package_stylesheet_moved_during_the_first_preparation_publishes_with_one_rebuild() {
    install_publishes(&|_| {
        (
            "node_modules/.store/two/theme.css",
            "node_modules/.store/one/theme.css",
        )
    })
    .await;
}

/// Vite read the import, and no watcher observes `lib/palette` yet.
#[tokio::test]
async fn a_stylesheet_that_vite_imported_publishes_a_replacement_with_one_rebuild() {
    let mut serve = Serve::configured(&source("Home"), &|root, sidecar| {
        fs::create_dir_all(root.join("lib/palette")).unwrap();
        fs::create_dir(root.join("lib/staged")).unwrap();
        let target = root.join("lib/palette/colors.css");
        installed(&target, ":root { --theme: before }");
        let next = root.join("lib/staged/next");
        installed(&next, ":root { --theme: after }");
        write(
            &root.join("theme.css"),
            "@import './lib/palette/colors.css';",
        );
        write(
            &root.join("mokly.config.json"),
            r#"{"compiler":"vite","stylesheets":[{"match":"**","stylesheets":["theme.css"]}]}"#,
        );
        let reply = r#""lib/palette/colors.css":"#;
        install_before_the_core_gets(reply, sidecar, &next, &target);
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    assert_eq!(rebuilds(&serve).await, 1);
    let css = get(&serve.host, "/static/mokly-generated/styles/theme.css").await;
    assert!(css.contains("--theme: after"), "{css}");
    serve.stop().await;
}
