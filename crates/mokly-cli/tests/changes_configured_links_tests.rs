//! A build warns for each ignored link by which the configuration reaches a folder.

use std::fs;

#[expect(dead_code, reason = "this test uses the configured CLI command")]
mod changes_support;
#[path = "changes_support/links.rs"]
mod links;
use changes_support::{base, run_configured, write};
use links::link_directory;

const IGNORED: &str = "generated/\n/chain\n/linked\n/repeat\n/setup\n/through\n";

const CONFIG: &str = r#"{
  "review": { "base": "fixture-base" },
  "roots": [
    { "dir": "specs" },
    { "dir": "linked" },
    { "dir": "through/pages" },
    { "dir": "chain" },
    { "dir": "authored" },
    { "dir": "generated/pages" }
  ],
  "storybook": "setup"
}"#;

const WARNINGS: &str = concat!(
    "[mokly/warning] configuration \"mokly.config.json\": module chain is ignored by Git, so a later base cannot load it\n",
    "[mokly/warning] configuration \"mokly.config.json\": module linked is ignored by Git, so a later base cannot load it\n",
    "[mokly/warning] configuration \"mokly.config.json\": module repeat is ignored by Git, so a later base cannot load it\n",
    "[mokly/warning] configuration \"mokly.config.json\": module setup is ignored by Git, so a later base cannot load it\n",
    "[mokly/warning] configuration \"mokly.config.json\": module through/pages is ignored by Git, so a later base cannot load it\n",
);

#[test]
fn build_warns_for_each_ignored_link_of_a_configured_folder() {
    let root = base(&[
        (
            ".gitignore",
            &format!("node_modules/\nmokly-static/\n{IGNORED}"),
        ),
        ("specs/home.screen.html", &screen("Home")),
        ("shared/one/one.screen.html", &screen("One")),
        ("shared/two/pages/two.screen.html", &screen("Two")),
        ("shared/three/three.screen.html", &screen("Three")),
        ("shared/four/four.screen.html", &screen("Four")),
        ("shared/setup/main.js", "export default { stories: [] };"),
        ("shared/unused/unused.screen.html", &screen("Unused")),
    ]);
    let root = root.path();
    for (name, target) in [
        ("linked", "shared/one"),
        ("through", "shared/two"),
        ("repeat", "shared/three"),
        ("chain", "repeat"),
        ("authored", "shared/four"),
        ("setup", "shared/setup"),
        ("generated/unused", "shared/unused"),
    ] {
        fs::create_dir_all(root.join(name).parent().unwrap()).unwrap();
        link_directory(&root.join(target), &root.join(name));
    }
    write(root, "generated/pages/five.screen.html", &screen("Five"));
    write(root, "mokly.config.json", CONFIG);

    let run = |arguments: &[&str]| run_configured(root, arguments, None, &[], "plain");
    let build = run(&["build"]);
    assert_eq!(String::from_utf8(build.stderr).unwrap(), WARNINGS);
    assert_eq!(build.status.code(), Some(0));

    let strict = run(&["build", "--strict"]);
    assert_eq!(
        String::from_utf8(strict.stderr).unwrap(),
        format!("{WARNINGS}[mokly/build-invalid] 5 build warnings with --strict\n")
    );
    assert_eq!(strict.status.code(), Some(1));

    write(root, ".gitignore", "node_modules/\nmokly-static/\n");
    let untracked = run(&["build", "--strict"]);
    assert_eq!(String::from_utf8(untracked.stderr).unwrap(), "");
    assert_eq!(untracked.status.code(), Some(0));
}

fn screen(title: &str) -> String {
    format!("---\ntitle: {title}\ndescription: {title}.\n---\n<p>{title}</p>")
}
