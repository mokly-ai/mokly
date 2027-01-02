//! A link that leads nowhere fails a build. The file that gives the link its target publishes, in a
//! folder that no import writes.

use std::fs;
use std::os::unix::fs::symlink;

use super::sidecar_repair_tests::{Repair, assert_repairs, labelled};
use super::support::{Serve, source, write};

#[tokio::test]
async fn a_new_target_of_a_link_that_led_nowhere_publishes_without_another_edit() {
    for compiler in ["mokly", "vite"] {
        let mut serve = Serve::configured(&source("Home"), &|root, _| {
            write(
                &root.join("mokly.config.json"),
                &format!(r#"{{"compiler":"{compiler}"}}"#),
            );
            for folder in ["kit", "real"] {
                fs::create_dir(root.join(folder)).unwrap();
            }
            for (link, target) in [
                ("kit/file.ts", "../real/file.ts"),
                ("kit/chain.ts", "../real/next.ts"),
                ("real/next.ts", "last.ts"),
                ("kit/folder", "../real/folder"),
            ] {
                symlink(target, root.join(link)).unwrap();
            }
        })
        .await;
        serve.listening().await;
        serve.ready(0, "Home").await;
        let repair = |specifier: &str, file| Repair {
            edit: ("specs/home.mockup.tsx", labelled(specifier)),
            fix: (file, "export const label = 'fixed';"),
        };
        assert_repairs(
            &serve,
            &[
                repair("../kit/file", "real/file.ts"),
                repair("../kit/chain", "real/last.ts"),
                repair("../kit/folder/label", "real/folder/label.ts"),
            ],
        )
        .await;
        assert!(serve.html().await.contains("fixed"), "{compiler}");
        serve.stop().await;
    }
}
