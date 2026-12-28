//! Serve prepares its kept base again when a linked file that only the base read changes.

use std::fs;
use std::os::unix::fs::symlink;

use serde_json::Value;

use super::html_dependency_tests::git;
use super::support::{Serve, write};

#[tokio::test]
async fn an_edit_after_a_linked_file_changed_compares_with_a_new_base() {
    let mut serve = Serve::configured("", &|root, _| {
        fs::remove_file(root.join("specs/home.mockup.tsx")).unwrap();
        fs::remove_file(root.join("node_modules")).unwrap();
        fs::create_dir_all(root.join("node_modules/@acme")).unwrap();
        fs::create_dir_all(root.join("packages/ui")).unwrap();
        symlink(
            root.join("packages/ui"),
            root.join("node_modules/@acme/ui"),
        )
        .unwrap();
        write(&root.join("packages/ui/package.json"), r#"{"name":"@acme/ui"}"#);
        write(&root.join("packages/ui/tone.txt"), "red");
        write(
            &root.join("postcss.mjs"),
            &format!(
                "import {{existsSync,readFileSync}} from 'node:fs';
const head = existsSync(import.meta.dirname + '/working.txt');
export default {{plugins:[{{postcssPlugin:'tone',Declaration(declaration){{
  if (declaration.value === 'none')
    declaration.value = head ? 'blue' : readFileSync({:?}, 'utf8');
}}}}]}};",
                root.join("node_modules/@acme/ui/tone.txt")
            ),
        );
        write(
            &root.join("mokly.config.json"),
            r#"{"postcss":"postcss.mjs","review":{"base":"HEAD"},"stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
        );
        write(&root.join("style.css"), ".home { color: none }");
        write(&root.join("specs/home.screen.html"), &screen("Home"));
        write(&root.join("specs/other.screen.html"), &screen("Other"));
        write(
            &root.join(".gitignore"),
            "node_modules/\n.fixture-sidecar/\n",
        );
        git(root, &["init", "-q"]);
        git(root, &["config", "user.name", "Fixture"]);
        git(root, &["config", "user.email", "fixture@mokly.invalid"]);
        git(root, &["add", "-A"]);
        git(root, &["commit", "-qm", "base"]);
        write(&root.join("working.txt"), "");
    })
    .await;
    serve.listening().await;
    serve.wait_line(0, "Changes ready").await;
    assert_eq!(home(&serve.index().await), "changed");
    for (tone, kind) in [("blue", "unmodified"), ("green", "changed")] {
        let start = serve.log_count();
        write(&serve.path("packages/ui/tone.txt"), tone);
        write(&serve.path("specs/other.screen.html"), &screen(tone));
        serve.wait_line(start, "Changes ready").await;
        assert_eq!(home(&serve.index().await), kind, "{tone}");
    }
    serve.stop().await;
}

fn screen(title: &str) -> String {
    format!("---\ntitle: {title}\n---\n<p class=\"home\">{title}</p>")
}

fn home(index: &Value) -> &str {
    let screens = index["screens"].as_array().unwrap();
    let home = screens.iter().find(|screen| screen["path"] == "home");
    home.unwrap()["changes"]["kind"].as_str().unwrap()
}
