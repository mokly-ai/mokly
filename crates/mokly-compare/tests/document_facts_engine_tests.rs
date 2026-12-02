//! The comparison records which documents keep their bytes and which hold embed markup.

use mokly_compare::comparison_types::ComparisonResult;

#[expect(
    dead_code,
    reason = "the shared fixture also supports other comparison entrypoints"
)]
mod engine_support;

use engine_support::Fixture;

/// The `(same_document, before_embed_markup)` pair of each document of one classified entry.
fn facts(result: &ComparisonResult, path: &str) -> Vec<(bool, bool)> {
    result
        .entries
        .iter()
        .find(|entry| entry.path == path)
        .unwrap_or_else(|| panic!("no classified entry {path}"))
        .documents
        .iter()
        .map(|document| (document.same_document, document.before_embed_markup))
        .collect()
}

#[test]
fn documents_record_equal_bytes_on_one_route_and_before_embed_markup() {
    let fixture = Fixture::new(&[
        (
            "specs/same.screen.html",
            "---\ntitle: Same\n---\n<p>Same</p>",
        ),
        (
            "specs/edited.screen.html",
            "---\ntitle: Edited\n---\n<p>Before</p>",
        ),
        (
            "specs/framed.screen.html",
            "---\ntitle: Framed\n---\n<iframe src=\"../same/index.mobile.html\"></iframe>",
        ),
        (
            "specs/old.screen.html",
            "---\ntitle: Kept\n---\n<p>Kept</p>",
        ),
        (
            "specs/gone.screen.html",
            "---\ntitle: Gone\n---\n<object data=\"../same/index.mobile.html\"></object>",
        ),
        (
            "specs/guide.page.html",
            "---\ntitle: Guide\n---\n<!doctype html><html><head><title>Guide</title></head><body><p>Guide</p></body></html>",
        ),
        (
            "specs/rooted.page.html",
            "---\ntitle: Rooted\n---\n<!doctype html><html><head><title>Rooted</title><base href=\"../\"></head><body><p>Rooted</p></body></html>",
        ),
        (
            "specs/framing.page.html",
            "---\ntitle: Framing\n---\n<!doctype html><html><head><title>Framing</title></head><body><iframe src=\"../same/index.mobile.html\"></iframe></body></html>",
        ),
    ]);
    fixture.edit(
        "specs/edited.screen.html",
        "---\ntitle: Edited\n---\n<p>After</p>",
    );
    fixture.relocate("specs/old.screen.html", "specs/new.screen.html");
    fixture.edit(
        "specs/new.screen.html",
        "---\ntitle: Kept\nmovedFrom: old\n---\n<p>Kept</p>",
    );
    fixture.remove("specs/gone.screen.html");
    let result = fixture.compare().unwrap();
    for (path, expected) in [
        ("same", (true, false)),
        ("edited", (false, false)),
        ("framed", (true, true)),
        ("new", (false, false)),
        ("gone", (false, true)),
        ("guide", (true, false)),
        ("framing", (true, true)),
        ("rooted", (true, true)),
    ] {
        let facts = facts(&result, path);
        assert!(!facts.is_empty(), "{path} has no compared document");
        assert!(
            facts.iter().all(|fact| *fact == expected),
            "{path}: {facts:?}, expected {expected:?} for each document"
        );
    }
}
