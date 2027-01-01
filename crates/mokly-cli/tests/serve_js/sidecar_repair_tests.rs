//! A failure that the sidecar finds publishes when a file that it read or missed changes.

use std::fs;
use std::time::Duration;

use super::stylesheet_repair_tests::{FAILURE, revision};
use super::support::{Serve, source, write};

const SCREEN: &str = "specs/home.mockup.tsx";

/// One edit that fails, and the repair in a folder that Serve does not watch.
pub(super) struct Repair {
    /// The saved file and its text, which make the rebuild fail.
    pub(super) edit: (&'static str, String),
    /// The file that repairs the failure, and its text.
    pub(super) fix: (&'static str, &'static str),
}

/// A screen that shows `label` of the module `specifier`.
pub(super) fn labelled(specifier: &str) -> String {
    format!(
        "import {{ label }} from '{specifier}';\n{}",
        source("Home").replace("Home</h1>", "Home {label}</h1>")
    )
}

/// Make each failure and its repair in turn. No rebuild fails again after its failure.
pub(super) async fn assert_repairs(serve: &Serve, repairs: &[Repair]) {
    for (index, Repair { edit, fix }) in repairs.iter().enumerate() {
        let before = revision(serve).await;
        let start = serve.log_count();
        write(&serve.path(edit.0), &edit.1);
        serve.wait_line(start, FAILURE).await;
        fs::create_dir_all(serve.path(fix.0).parent().unwrap()).unwrap();
        write(&serve.path(fix.0), fix.1);
        serve.ready(before - 1, "Home").await;
        let lines = serve.lines.lock().unwrap();
        let failures = lines.iter().filter(|line| line.contains(FAILURE)).count();
        assert_eq!(failures, index + 1, "{}: {lines:?}", fix.0);
    }
}

#[tokio::test]
async fn a_file_that_a_failed_module_bundle_reads_or_misses_publishes_without_another_edit() {
    let mut serve = Serve::start(&source("Home")).await;
    serve.ready(0, "Home").await;
    for (file, text) in [
        ("syntax/label.ts", "export const label = = 1;"),
        (
            "throws/label.ts",
            "throw new Error('broken'); export const label = 1;",
        ),
    ] {
        fs::create_dir(serve.path(file).parent().unwrap()).unwrap();
        write(&serve.path(file), text);
    }
    let repair = |specifier: &str, file| Repair {
        edit: (SCREEN, labelled(specifier)),
        fix: (file, "export const label = 'fixed';"),
    };
    assert_repairs(
        &serve,
        &[
            repair("../parts/new/gone", "parts/new/gone.ts"),
            repair("../syntax/label", "syntax/label.ts"),
            repair("../throws/label", "throws/label.ts"),
        ],
    )
    .await;
    assert!(serve.html().await.contains("fixed"));
    serve.stop().await;
}

#[tokio::test]
async fn a_file_that_a_failed_plugin_reads_or_misses_publishes_without_another_edit() {
    let mut serve = Serve::configured(&source("Home"), &|root, _| {
        write(
            &root.join("mokly.config.json"),
            r#"{"postcss":"postcss.mjs"}"#,
        );
        write(
            &root.join("postcss.mjs"),
            "import fs from 'node:fs';
            import path from 'node:path';
            const plugin = {
              postcssPlugin: 'rules',
              Once(root, { result }) {
                const css = root.source.input.css;
                const rules = (name) => path.join(import.meta.dirname, 'rules', name);
                if (css.includes('rejects') && fs.readFileSync(rules('read.txt'), 'utf8') !== 'good')
                  throw new Error('rejected');
                if (css.includes('misses')) fs.readFileSync(rules('gone.txt'));
                if (css.includes('reports'))
                  result.messages.push({ type: 'dependency', plugin: 'rules', file: rules('new/reported.txt') });
                if (css.includes('collects')) {
                  result.messages.push({ type: 'dir-dependency', plugin: 'rules', dir: rules('set'), glob: '*.txt' });
                  if (fs.readdirSync(rules('set')).length < 2) throw new Error('one more rule');
                }
              },
            };
            export default { plugins: [plugin] };",
        );
        fs::create_dir_all(root.join("rules/set")).unwrap();
        write(&root.join("rules/set/one.txt"), "good");
        write(&root.join("rules/read.txt"), "bad");
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    let repair = |word: &str, file| Repair {
        edit: (
            "specs/view.module.css",
            format!("/* {word} */ .card {{ color: red }}"),
        ),
        fix: (file, "good"),
    };
    assert_repairs(
        &serve,
        &[
            repair("rejects", "rules/read.txt"),
            repair("misses", "rules/gone.txt"),
            repair("reports", "rules/new/reported.txt"),
            repair("collects", "rules/set/two.txt"),
        ],
    )
    .await;
    serve.stop().await;
}

/// The plugin waits after its read until the test saved the file, so the save lies in the attempt.
#[tokio::test]
async fn a_save_while_a_plugin_fails_with_the_older_text_publishes_without_another_edit() {
    let mut serve = Serve::configured(&source("Home"), &|root, _| {
        write(
            &root.join("mokly.config.json"),
            r#"{"postcss":"postcss.mjs"}"#,
        );
        write(
            &root.join("postcss.mjs"),
            "import fs from 'node:fs';
            const at = (name) => import.meta.dirname + '/' + name;
            export default { plugins: [{
              postcssPlugin: 'rules',
              async Once(root) {
                if (!root.source.input.css.includes('rejects')) return;
                if (fs.readFileSync(at('rules/read.txt'), 'utf8') === 'good') return;
                fs.writeFileSync(at('cache/read'), '');
                while (!fs.existsSync(at('cache/saved'))) await new Promise((done) => setTimeout(done, 5));
                throw new Error('rejected');
              },
            }] };",
        );
        fs::create_dir(root.join("cache")).unwrap();
        fs::create_dir(root.join("rules")).unwrap();
        write(&root.join("rules/read.txt"), "bad");
    })
    .await;
    serve.listening().await;
    let first = serve.ready(0, "Home").await;
    write(
        &serve.path("specs/view.module.css"),
        "/* rejects */ .card { color: red }",
    );
    let read = serve.path("cache/read");
    tokio::time::timeout(Duration::from_secs(20), async {
        while !read.exists() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    })
    .await
    .unwrap();
    write(&serve.path("rules/read.txt"), "good");
    write(&serve.path("cache/saved"), "");
    let previous = first["revision"].as_u64().unwrap();
    serve.ready(previous, "Home").await;
    serve.stop().await;
}

/// The core rejects the asset after Vite transformed the stylesheet that names it.
#[tokio::test]
async fn a_file_that_a_failed_vite_build_reads_publishes_without_another_edit() {
    let mut serve = Serve::configured(&source("Home"), &|root, _| {
        write(&root.join("mokly.config.json"), r#"{"compiler":"vite"}"#);
        write(&root.join("vite.config.ts"), "export default {};");
        fs::create_dir(root.join("lib")).unwrap();
        write(&root.join("lib/syntax.ts"), "export const label = = 1;");
        fs::create_dir(root.join("theme")).unwrap();
        write(
            &root.join("theme/new.css"),
            ".new { background: url('/gone.svg') }",
        );
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    assert_repairs(
        &serve,
        &[
            Repair {
                edit: (SCREEN, labelled("../lib/syntax")),
                fix: ("lib/syntax.ts", "export const label = 'fixed';"),
            },
            Repair {
                edit: (SCREEN, labelled("../lib/new/gone")),
                fix: ("lib/new/gone.ts", "export const label = 'fixed';"),
            },
            Repair {
                edit: (
                    "specs/view.module.css",
                    "@import '../theme/new.css'; .card { color: red }".into(),
                ),
                fix: ("theme/new.css", ".new { color: blue }"),
            },
            Repair {
                edit: (
                    "specs/view.module.css",
                    "@import '../theme/new/gone.css'; .card { color: red }".into(),
                ),
                fix: ("theme/new/gone.css", ".gone { color: blue }"),
            },
            Repair {
                edit: (
                    "vite.config.ts",
                    "import { config } from './tools/config'; export default config;".into(),
                ),
                fix: ("tools/config.ts", "export const config = {};"),
            },
        ],
    )
    .await;
    serve.stop().await;
}

#[tokio::test]
async fn a_file_that_the_configuration_misses_publishes_without_another_edit() {
    let mut serve = Serve::start(&source("Home")).await;
    serve.ready(0, "Home").await;
    let repair = |config: &str, file, text| Repair {
        edit: ("mokly.config.json", config.into()),
        fix: (file, text),
    };
    assert_repairs(
        &serve,
        &[
            repair(
                r#"{"stylesheets":[{"match":"**","stylesheets":["theme/new.css"]}]}"#,
                "theme/new.css",
                ".new { color: red }",
            ),
            repair(
                r#"{"postcss":"tools/postcss.mjs"}"#,
                "tools/postcss.mjs",
                "export default { plugins: [] };",
            ),
        ],
    )
    .await;
    serve.stop().await;
}
