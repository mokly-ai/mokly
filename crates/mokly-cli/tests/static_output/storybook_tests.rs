//! Static Storybook families use the public index and detail readers.

use std::collections::BTreeSet;
use std::fs;
#[cfg(unix)]
use std::process::{Command, Stdio};
#[cfg(unix)]
use std::thread;
#[cfg(unix)]
use std::time::{Duration, Instant};

use mokly_model::detail_usage_read::UsageRead;
use mokly_model::family_validation::FamilyValidation;
use mokly_model::namespace;
use mokly_model::public_records::CatalogueComponent;
use mokly_model::readers;

use super::diagnostic_support::fixture::{fixture, write};

#[test]
fn stories_share_a_family_file_and_keep_implicit_slot_usage() {
    let root = fixture();
    write(
        root.path(),
        "specs/badge.tsx",
        "export function Badge({children}) { return <b>{children}</b>; }",
    );
    write(
        root.path(),
        "specs/badge.stories.tsx",
        r#"import { Badge } from "./badge.js";
export default { title: "Badge", component: Badge };
export const Main = { render: () => <Badge /> };
export const Compact = { render: () => <Badge>Compact</Badge> };"#,
    );
    write(
        root.path(),
        "specs/composite.stories.tsx",
        r#"import { Badge } from "./badge.js";
export default { title: "Composite" };
export const Main = { render: () => <Badge><span>Label</span></Badge> };"#,
    );
    let result = root
        .command()
        .args(["build", "--no-changes", "--strict", "--out", "site"])
        .output()
        .unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );

    let output = root.path().join("site");
    let index = fs::read_to_string(output.join(namespace::viewer("index.json"))).unwrap();
    let index = readers::index(&index).unwrap();
    let badge_records: Vec<_> = index
        .components
        .iter()
        .filter(|component| component.fields().entry.path.starts_with("badge"))
        .collect();
    let [
        CatalogueComponent::Parent(badge),
        CatalogueComponent::Variant(compact),
    ] = badge_records.as_slice()
    else {
        panic!("expected a Badge parent and variant in the index");
    };
    assert_eq!(badge.fields.entry.path, "badge");
    assert_eq!(badge.fields.story.as_ref().unwrap().name, "Main");
    assert!(badge.fields.slots.is_empty());
    assert_eq!(compact.fields.entry.path, "badge/Compact");
    assert_eq!(compact.fields.story.as_ref().unwrap().name, "Compact");
    assert_eq!(compact.variant_of, "badge");

    let entries = output.join(namespace::viewer("entries"));
    let files: BTreeSet<_> = fs::read_dir(&entries)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    assert_eq!(
        files,
        BTreeSet::from(["badge.json".into(), "composite.json".into()])
    );
    let badge_family =
        readers::detail(&fs::read_to_string(entries.join("badge.json")).unwrap()).unwrap();
    assert_eq!(
        badge_family
            .entries()
            .map(|detail| detail.path())
            .collect::<Vec<_>>(),
        ["badge", "badge/Compact"]
    );
    let composite_family =
        readers::detail(&fs::read_to_string(entries.join("composite.json")).unwrap()).unwrap();
    let mut validation = FamilyValidation::new(&index, [&badge_family]);
    validation.validate_family(&badge_family).unwrap();
    validation.validate_family(&composite_family).unwrap();
    let view = composite_family
        .entries()
        .next()
        .unwrap()
        .views()
        .next()
        .unwrap();
    let UsageRead::Ready {
        instances, slots, ..
    } = view.usage()
    else {
        panic!("expected ready usage");
    };
    assert_eq!(instances.len(), 1);
    assert_eq!(instances[0].record.component_id, "badge");
    assert_eq!(slots.len(), 1);
    assert_eq!(slots[0].name, "children-0");
    assert_eq!(slots[0].instance_key, instances[0].record.key);
}

#[test]
fn an_output_inside_a_root_from_main_leaves_the_source_tree_unchanged() {
    let root = fixture();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"roots":[{}],"storybook":".storybook"}"#,
    );
    write(
        root.path(),
        ".storybook/main.ts",
        r#"export default { stories: ["../specs/*.stories.tsx"] };"#,
    );
    write(
        root.path(),
        "specs/badge.stories.tsx",
        r#"export default { title: "Badge" }; export const Main = { render: () => <b>Badge</b> };"#,
    );
    let build = |output: &str| {
        root.command()
            .args(["build", "--no-changes", "--out", output])
            .output()
            .unwrap()
    };
    let result = build("specs/generated/site");
    let stderr = String::from_utf8_lossy(&result.stderr);
    assert_eq!(result.status.code(), Some(1), "{stderr}");
    assert!(
        stderr.starts_with("[mokly/export-invalid] Unsafe output directory: "),
        "{stderr}"
    );
    let entries: Vec<_> = fs::read_dir(root.path().join("specs"))
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(entries, ["badge.stories.tsx"]);

    let result = build("generated/site");
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
}

#[cfg(unix)]
#[test]
fn a_signal_during_the_pool_startup_runs_no_main_file() {
    let root = fixture();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"roots":[{}],"storybook":".storybook"}"#,
    );
    write(
        root.path(),
        ".storybook/main.ts",
        r#"import fs from "node:fs"; fs.writeFileSync("main-ran", ""); export default { stories: ["../specs/*.stories.tsx"] };"#,
    );
    fs::create_dir(root.path().join("specs")).unwrap();
    let ready = root.path().join("ready");
    let child = root
        .command()
        .args(["build", "--no-changes", "--out", "generated/site"])
        .env("MOKLY_TEST_STATIC_FAULTS", "pool")
        .env("MOKLY_TEST_STATIC_READY", &ready)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(30);
    while !ready.exists() && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(10));
    }
    let signal = Command::new("kill")
        .args(["-INT", &child.id().to_string()])
        .status()
        .unwrap();
    assert!(signal.success());
    let result = child.wait_with_output().unwrap();
    assert_eq!(result.status.code(), Some(1));
    assert_eq!(
        String::from_utf8_lossy(&result.stderr),
        "[mokly/build-invalid] build cancelled\n"
    );
    assert!(ready.exists());
    assert!(!root.path().join("main-ran").exists());
    assert!(!root.path().join("generated").exists());
}
