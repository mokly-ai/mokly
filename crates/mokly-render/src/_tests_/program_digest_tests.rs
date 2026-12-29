//! The program digest follows what runs, and leaves out where it runs.

use std::sync::Arc;

use mokly_sidecar::compiled::{
    CompiledGeneration, ContentInputs, PhysicalInput, UncapturedEvidence,
};
use mokly_sidecar::methods::Bundle;

use super::program_digest;
use crate::render_environment::render_environment_support::{params_at, physical, result};

type Edit = fn(&mut CompiledGeneration, &str);

fn file(compiled: &mut CompiledGeneration, path: &str, digest: &str) {
    let input = PhysicalInput::File {
        digest: digest.into(),
    };
    let evidence = Arc::make_mut(&mut compiled.reuse_evidence);
    evidence.inputs.insert(physical(path), input);
}

/// The digest of one checkout's program after an edit.
fn digest(root: &str, edit: Edit) -> Option<String> {
    let params: Bundle = params_at(root);
    let react = format!("{root}/node_modules/react/index.js");
    let bundle = result(&format!("{root}/node_modules"), &react);
    let mut compiled = Arc::unwrap_or_clone(bundle.compiled);
    let folder = serde_json::to_string(&format!("{}/specs/a.tsx", params.source_root)).unwrap();
    let manifests = [
        ("node_modules/react/package.json", Some("react@1")),
        ("node_modules/react/dist/package.json", None),
        ("../jsconfig.json", None),
    ];
    compiled.content_inputs = Some(ContentInputs {
        toolchain: "toolchain@1".into(),
        manifests: manifests
            .map(|(name, digest)| {
                let path = match name.strip_prefix("../") {
                    Some(name) => format!("{}/{name}", root.rsplit_once('/').unwrap().0),
                    None => format!("{root}/{name}"),
                };
                let path = physical(&path);
                (path, digest.map(str::to_owned))
            })
            .into(),
    });
    compiled.runtime_key = format!("runtime of {root}");
    compiled.code = format!("require(\"{}\");site({folder});", compiled.runtime_key);
    file(&mut compiled, &format!("{root}/tsconfig.json"), "config@1");
    file(&mut compiled, "/shared/package.json", "shared@1");
    edit(&mut compiled, root);
    program_digest(&params, &compiled)
}

#[test]
fn equal_programs_in_two_folders_share_a_digest() {
    let first = digest("/one", |_, _| {});
    assert!(first.is_some());
    assert_eq!(first, digest("/deep/er/two", |_, _| {}));
}

#[test]
fn every_input_of_the_program_moves_its_digest() {
    let edits: [(&str, Edit); 7] = [
        ("code", |c, _| c.code.push_str("run();")),
        ("toolchain", |c, _| {
            c.content_inputs.as_mut().unwrap().toolchain = "toolchain@2".into();
        }),
        ("file in a root", |c, root| {
            file(c, &format!("{root}/tsconfig.json"), "config@2");
        }),
        ("file outside every root", |c, _| {
            file(c, "/shared/package.json", "shared@2");
        }),
        ("nearer manifest that links a known file", |c, root| {
            let manifests = &mut c.content_inputs.as_mut().unwrap().manifests;
            let nearer = physical(&format!("{root}/node_modules/react/dist/package.json"));
            manifests.insert(nearer, Some("react@1".into()));
        }),
        ("metadata", |c, _| {
            let changed = Some("changed".into());
            c.metadata_inputs.insert("package.json".into(), changed);
        }),
        ("authored placeholder", |c, root| {
            c.code = c.code.replace(&physical(root), "\\0source");
        }),
    ];
    let before = digest("/one", |_, _| {});
    for (label, edit) in edits {
        let after = digest("/one", edit);
        assert!(after.is_some(), "{label}");
        assert_ne!(before, after, "{label}");
    }
}

#[test]
fn a_program_without_proof_has_no_digest() {
    let edits: [(&str, Edit); 5] = [
        ("incomplete", |c, _| {
            Arc::make_mut(&mut c.reuse_evidence).complete = false;
        }),
        ("Serve edit", |c, _| {
            let evidence = Arc::make_mut(&mut c.reuse_evidence);
            evidence.uncaptured = Some(UncapturedEvidence::ServeEdit);
        }),
        ("no content inputs", |c, _| c.content_inputs = None),
        ("folder", |c, _| c.code.push_str("show(__dirname);")),
        ("working directory", |c, _| {
            c.code.push_str("show(process.cwd());");
        }),
    ];
    for (label, edit) in edits {
        assert_eq!(digest("/one", edit), None, "{label}");
    }
}
