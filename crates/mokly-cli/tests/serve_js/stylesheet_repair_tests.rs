//! A failed stylesheet publishes when a file that it reads or misses changes.

use std::fs;

use super::support::{Serve, get, source, write};

pub(super) const FAILURE: &str = "The last good catalogue is still being served.";

/// The revision that Serve publishes now.
pub(super) async fn revision(serve: &Serve) -> u64 {
    serve.index().await["revision"].as_u64().unwrap()
}

/// Save `import` in the stylesheet that the screen imports, and wait for the failed rebuild.
async fn save_import(serve: &Serve, import: &str) {
    save(
        serve,
        &format!("@import '{import}'; .card {{ color: red }}"),
    )
    .await;
}

/// Save the stylesheet that the screen imports, and wait for the failed rebuild.
async fn save(serve: &Serve, css: &str) {
    let start = serve.log_count();
    write(&serve.path("specs/view.module.css"), css);
    serve.wait_line(start, FAILURE).await;
}

#[tokio::test]
async fn a_target_in_a_new_folder_publishes_without_another_edit() {
    let mut serve = Serve::start(&source("Home")).await;
    serve.ready(0, "Home").await;
    for (import, folder, file) in [
        ("../theme/colors.css", "theme", "theme/colors.css"),
        (
            "../theme/sizes/all.css",
            "theme/sizes",
            "theme/sizes/all.css",
        ),
    ] {
        let before = revision(&serve).await;
        save_import(&serve, import).await;
        fs::create_dir(serve.path(folder)).unwrap();
        write(
            &serve.path(file),
            &format!(".repaired {{ --from: '{file}' }}"),
        );
        serve.ready(before - 1, "Home").await;
        let route = "/static/mokly-generated/styles/specs/home.mockup.tsx.css";
        let css = get(&serve.host, route).await;
        assert!(css.contains(file), "{css}");
    }
    serve.stop().await;
}

#[tokio::test]
async fn a_file_that_a_failed_stylesheet_reads_publishes_without_another_edit() {
    let mut serve = Serve::start(&source("Home")).await;
    serve.ready(0, "Home").await;
    let route = "/static/mokly-generated/styles/specs/home.mockup.tsx.css";
    fs::create_dir(serve.path("theme")).unwrap();
    write(&serve.path("theme/broken.css"), ".a { color: red }}} {{{");
    for (css, file, repair, expected) in [
        (
            "@import '../theme/broken.css'; .card { color: red }",
            "theme/broken.css",
            ".repaired { color: blue }",
            ".repaired",
        ),
        (
            ".card { background: url('../media/new.svg') }",
            "media/new.svg",
            "<svg xmlns='http://www.w3.org/2000/svg'/>",
            "media/new.svg",
        ),
    ] {
        let before = revision(&serve).await;
        save(&serve, css).await;
        fs::create_dir_all(serve.path(file).parent().unwrap()).unwrap();
        write(&serve.path(file), repair);
        serve.ready(before - 1, "Home").await;
        let css = get(&serve.host, route).await;
        assert!(css.contains(expected), "{css}");
    }
    serve.stop().await;
}

/// An installation outside the repository is watched only through its dependency root.
#[tokio::test]
async fn a_package_that_appears_in_an_outside_installation_publishes_without_another_edit() {
    let installation = tempfile::tempdir().unwrap();
    let mut serve = Serve::options("", "1", "rich", &|root, _| {
        fs::remove_file(root.join("specs/home.mockup.tsx")).unwrap();
        fs::remove_file(root.join("node_modules")).unwrap();
        std::os::unix::fs::symlink(installation.path(), root.join("node_modules")).unwrap();
        write(
            &root.join("mokly.config.json"),
            r#"{"stylesheets":[{"match":"**","stylesheets":["theme.css"]}]}"#,
        );
        write(&root.join("theme.css"), ".theme { color: red }");
        write(
            &root.join("specs/home.screen.html"),
            "---\ntitle: Home\n---\n<p>Home</p>",
        );
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    let before = revision(&serve).await;
    let start = serve.log_count();
    write(&serve.path("theme.css"), "@import 'fresh/theme.css';");
    serve.wait_line(start, FAILURE).await;
    let package = installation.path().join("fresh");
    fs::create_dir(&package).unwrap();
    write(&package.join("theme.css"), ".repaired { color: blue }");
    serve.ready(before - 1, "Home").await;
    let css = get(&serve.host, "/static/mokly-generated/styles/theme.css").await;
    assert!(css.contains(".repaired"), "{css}");
    serve.stop().await;
}
