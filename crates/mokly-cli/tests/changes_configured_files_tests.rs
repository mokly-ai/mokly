//! Configured files that Git ignores warn before a later base lacks them.

use std::fs;
use std::path::{Path, PathBuf};

#[expect(
    dead_code,
    reason = "the warning assertion uses the plain output helper"
)]
mod changes_support;
#[path = "changes_support/links.rs"]
mod links;

use changes_support::{base, run_configured, write};
use links::link_directory;

const CARD: &str = "import {defineComponent} from '@mokly/mokly'; export const card=defineComponent({title:'Card',description:'',props:{},element:'ui-card',stylesheets:['generated/card.css'],propSchema:{type:'object',additionalProperties:false,properties:{}},render:()=> <p className='card'>Card</p>});";

#[test]
fn strict_build_warns_for_each_ignored_configured_file_link_and_link_target() {
    let root = base(&[
        (
            ".gitignore",
            "node_modules\nmokly-static/\ngenerated/\ndist/\n",
        ),
        (
            "packages/theme/package.json",
            r#"{"name":"fixture-theme","exports":{"./skin.css":"./dist/skin.css"}}"#,
        ),
        (
            "dependencies/package.json",
            r#"{"name":"fixture-dependencies"}"#,
        ),
        ("style.css", "@import 'fixture-theme/skin.css';"),
    ]);
    let path = root.path();
    let modules = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../node_modules");
    fs::create_dir(path.join("node_modules")).unwrap();
    for name in ["@mokly", "react", "react-dom"] {
        link_directory(&modules.join(name), &path.join("node_modules").join(name));
    }
    link_directory(
        &path.join("packages/theme"),
        &path.join("node_modules/fixture-theme"),
    );
    link_directory(&modules, &path.join("dependencies/node_modules"));
    for (file, body) in [
        (
            "mokly.config.json",
            r#"{"review":{"base":"fixture-base"},"renderer":"renderer.mjs","moduleResolution":{"packageRoots":["dependencies"]},"postcss":"generated/postcss.mjs","stylesheets":[{"match":"**","stylesheets":["style.css","packages/theme/dist/skin.css"]}]}"#,
        ),
        (
            "generated/renderer.mjs",
            "export default ({children}) => children;",
        ),
        ("postcss.mjs", "export default { plugins: [] };"),
        ("generated/card.css", ".card { color: red }"),
        ("packages/theme/dist/skin.css", ".skin { color: red }"),
        ("specs/card.mockup.tsx", CARD),
    ] {
        write(path, file, body);
    }
    link_file(
        &path.join("generated/renderer.mjs"),
        &path.join("renderer.mjs"),
    );
    link_file(
        &path.join("postcss.mjs"),
        &path.join("generated/postcss.mjs"),
    );

    let output = run_configured(path, &["build", "--strict"], None, &[], "plain");

    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(1), "{stderr}");
    assert_eq!(
        stderr,
        concat!(
            "[mokly/warning] configuration \"mokly.config.json\": module generated/card.css is ignored by Git, so a later base cannot load it\n",
            "[mokly/warning] configuration \"mokly.config.json\": module generated/postcss.mjs is ignored by Git, so a later base cannot load it\n",
            "[mokly/warning] configuration \"mokly.config.json\": module generated/renderer.mjs is ignored by Git, so a later base cannot load it\n",
            "[mokly/warning] configuration \"mokly.config.json\": module packages/theme/dist/skin.css is ignored by Git, so a later base cannot load it\n",
            "[mokly/build-invalid] 4 build warnings with --strict\n",
        )
    );
}

fn link_file(target: &Path, link: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, link).unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_file(target, link).unwrap();
}
