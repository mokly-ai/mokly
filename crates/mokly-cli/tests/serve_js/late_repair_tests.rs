//! A step after a good bundle fails because of a file of the bundle. The repair of this file
//! publishes, also in a folder that Serve does not watch.

use std::fs;

use super::sidecar_repair_tests::{Repair, assert_repairs};
use super::support::{Serve, source, write};

const SCREEN: &str = "specs/home.mockup.tsx";

/// The validation of the catalogue rejects the path that the module gives.
#[tokio::test]
async fn a_module_that_gives_an_invalid_definition_publishes_without_another_edit() {
    for compiler in ["mokly", "vite"] {
        let mut serve = Serve::configured(&source("Home"), &|root, _| {
            write(
                &root.join("mokly.config.json"),
                &format!(r#"{{"compiler":"{compiler}"}}"#),
            );
            fs::create_dir(root.join("moves")).unwrap();
            write(&root.join("moves/home.ts"), "export const moved = '//';");
        })
        .await;
        serve.listening().await;
        serve.ready(0, "Home").await;
        let screen = source("Home").replace("title:'Home',", "title:'Home',movedFrom:moved,");
        assert!(screen.contains("movedFrom"), "{screen}");
        assert_repairs(
            &serve,
            &[Repair {
                edit: (
                    SCREEN,
                    format!("import {{ moved }} from '../moves/home';\n{screen}"),
                ),
                fix: ("moves/home.ts", "export const moved = 'old-home';"),
            }],
        )
        .await;
        serve.stop().await;
    }
}

/// The two parts have a Vite setup each, so the bundle keeps the failure of a renderer. Only the
/// page of the second part needs that renderer, for its stylesheet.
#[tokio::test]
async fn a_module_of_a_linked_vite_renderer_publishes_without_another_edit() {
    let renderer = |import: &str| {
        format!(
            "import React from 'react'; import './skin.css'; {import}
            export default ({{ node }}) => <main>{{node}}</main>;"
        )
    };
    let mut serve = Serve::configured(&source("Home"), &|root, _| {
        write(
            &root.join("mokly.config.json"),
            r#"{"compiler":"vite","parts":[
              {"dir":".","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"},
              {"dir":"pages","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"}]}"#,
        );
        for folder in ["pages/specs", "kit/syntax", "kit/inner"] {
            fs::create_dir_all(root.join(folder)).unwrap();
        }
        for part in [root.to_owned(), root.join("pages")] {
            write(&part.join("vite.config.mjs"), "export default {};");
            write(&part.join("skin.css"), "main { color: red }");
            write(&part.join("renderer.tsx"), &renderer(""));
        }
        write(
            &root.join("pages/specs/page.screen.html"),
            "---\ntitle: Page\n---\n<p>Page</p>",
        );
        write(&root.join("kit/syntax/theme.ts"), "export const theme = ;");
        write(&root.join("kit/inner/theme.ts"), "import './gone/part';");
    })
    .await;
    serve.listening().await;
    serve.ready(0, "Home").await;
    let repair = |name: &str, file| Repair {
        edit: ("pages/renderer.tsx", renderer(&format!("import '{name}';"))),
        fix: (file, "export const theme = 1;"),
    };
    assert_repairs(
        &serve,
        &[
            repair("../kit/syntax/theme", "kit/syntax/theme.ts"),
            repair("../kit/gone/theme", "kit/gone/theme.ts"),
            repair("../kit/inner/theme", "kit/inner/gone/part.ts"),
        ],
    )
    .await;
    serve.stop().await;
}
