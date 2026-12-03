//! A pending comparison and the head writer share one stage inventory.

use mokly_model::namespace;
use mokly_model::output::ownership::Ownership;
use mokly_model::output::validation::MARKER;
use mokly_model::routes;

use crate::comparison_files::generated_snapshot_path;
use crate::stage_support::{active, writer, writer_for_discard};

#[test]
fn interleaved_head_and_comparison_writes_keep_each_record_and_the_marker() {
    let one = "one/index.html";
    let two = "two/index.html";
    let head_one = namespace::generated(one);
    let head_two = namespace::generated(two);
    let before_one = generated_snapshot_path(one);
    let before_two = generated_snapshot_path(two);
    let run = |interleaved: bool| {
        let (stage, writes) = writer(active());
        stage.write_file(&head_one, b"head one").unwrap();
        if !interleaved {
            stage.write_file(&head_two, b"head two").unwrap();
        }
        let mut pending = stage.comparison().unwrap();
        pending.write(&before_two, b"before two").unwrap();
        if interleaved {
            stage.write_file(&head_two, b"head two").unwrap();
        }
        pending.write(&before_one, b"before one").unwrap();
        let prefix = pending.finish().unwrap();
        let artifact = stage.finish(None).unwrap();
        let writes = writes.lock().unwrap();
        let files = writes.sorted();
        assert_eq!(files[head_one.as_str()], b"head one");
        assert_eq!(files[head_two.as_str()], b"head two");
        assert_eq!(files[&*format!("{prefix}{before_one}")], b"before one");
        assert_eq!(files[&*format!("{prefix}{before_two}")], b"before two");
        let marker = files[MARKER];
        assert_eq!(
            Ownership::parse(marker).unwrap().files,
            artifact.ownership.files
        );
        assert_eq!(artifact.ownership.files.len(), 4);
        (prefix, artifact.ownership.files, marker.to_vec())
    };
    let result = run(true);
    assert_eq!(result, run(false));
    assert_eq!(
        result.0,
        routes::comparison_generation(
            "1ec6c3f642226c45a3c0761ade0c31a0df751581f8ff5353855f4aa061a2ae13"
        )
    );
    assert_eq!(
        result
            .1
            .iter()
            .map(|entry| (entry.path.clone(), entry.size, entry.sha256.as_str()))
            .collect::<Vec<_>>(),
        [
            (
                format!("{}{before_one}", result.0),
                10,
                "426f2bd00f11e139ae232742ae7e693c0a2723ee3b6055c8ece1020138b6e679"
            ),
            (
                format!("{}{before_two}", result.0),
                10,
                "ab47f6a879fc34e6764b522c0ded0235a7d4661a0d971e3128e652089b6ffce6"
            ),
            (
                head_one,
                8,
                "bdddb6e928bdec42dcc143bfa83abf232716ae8c5712b3da20ef57021e7b2ba6"
            ),
            (
                head_two,
                8,
                "3cff0495c6bfbcbedebc9dfd23f8baa8da34c83d5db515841ab5c8d8cf81dd50"
            ),
        ]
    );
}

#[test]
fn discarding_comparison_files_and_deferred_bytes_keeps_the_head_writes() {
    let (stage, writes) = writer_for_discard();
    let mut pending = stage.comparison().unwrap();
    let mut deferred = pending.deferred_documents();
    pending.write("static/base.html", b"base").unwrap();
    deferred.save("later/index.html", b"deferred").unwrap();
    stage.write_file("static/head.html", b"head").unwrap();

    deferred.discard().unwrap();
    pending.discard().unwrap();
    let output = stage.finish(None).unwrap();
    assert_eq!(output.ownership.files.len(), 1);
    assert_eq!(output.ownership.files[0].path, "static/head.html");
    let writes = writes.lock().unwrap();
    let files = writes.sorted();
    assert_eq!(files["static/head.html"], b"head");
    assert_eq!(
        Ownership::parse(files[MARKER]).unwrap().files,
        output.ownership.files
    );
    assert_eq!(files.len(), 2);
    assert!(!writes.directories.iter().any(|path| path.contains("diffs")));
}
