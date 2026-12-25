//! A stylesheet import that is saved before its target publishes when the target appears.

use std::fs;

use super::support::{Serve, get, source, write};

const FAILURE: &str = "The last good catalogue is still being served.";

/// The revision that Serve publishes now.
async fn revision(serve: &Serve) -> u64 {
    serve.index().await["revision"].as_u64().unwrap()
}

/// Save `import` in the stylesheet that the screen imports, and wait for the failed rebuild.
async fn save_import(serve: &Serve, import: &str) {
    let start = serve.log_count();
    let css = format!("@import '{import}'; .card {{ color: red }}");
    write(&serve.path("specs/view.module.css"), &css);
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
