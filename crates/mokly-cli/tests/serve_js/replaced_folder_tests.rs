//! A folder that takes the place of a reported one, on the real file system of each platform.

use std::fs;

use super::stylesheet_repair_tests::revision;
use super::support::{Serve, source, write};

/// The plugin moves the prepared folder itself, so the move always comes before the failure. Serve
/// watches the root for the configuration, so each move stays below `tree`.
#[tokio::test]
async fn a_folder_that_replaces_a_reported_one_in_a_failed_run_publishes_without_another_edit() {
    let mut serve = Serve::configured(&source("Home"), &|root, _| {
        write(
            &root.join("mokly.config.json"),
            r#"{"postcss":"postcss.mjs"}"#,
        );
        write(
            &root.join("postcss.mjs"),
            "import fs from 'node:fs';
            import path from 'node:path';
            const at = (name) => path.join(import.meta.dirname, 'tree', name);
            const plugin = {
              postcssPlugin: 'rules',
              Once(root, { result }) {
                const top = /(near|far) /.exec(root.source.input.css)?.[1];
                if (!top) return;
                const dir = at(top + '/rules/set');
                result.messages.push({ type: 'dir-dependency', plugin: 'rules', dir, glob: '*.txt' });
                if (fs.readdirSync(dir).length > 1) return;
                const place = top === 'near' ? dir : at(top);
                fs.renameSync(place, at('old-' + top));
                fs.renameSync(at('new-' + top), place);
                throw new Error('one more rule');
              },
            };
            export default { plugins: [plugin] };",
        );
        for (folder, files) in [
            ("near/rules/set", 1),
            ("new-near", 2),
            ("far/rules/set", 1),
            ("new-far/rules/set", 2),
        ] {
            let folder = root.join("tree").join(folder);
            fs::create_dir_all(&folder).unwrap();
            for file in 0..files {
                write(&folder.join(format!("{file}.txt")), "good");
            }
        }
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    for top in ["near", "far"] {
        let before = revision(&serve).await;
        let css = format!("/* {top} */ .card {{ color: red }}");
        write(&serve.path("specs/view.module.css"), &css);
        serve.ready(before, "Home").await;
    }
    serve.stop().await;
}
