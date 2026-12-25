//! A speculative hint supplies no evidence at any depth of a view.

use super::engine_support::Fixture;

#[test]
fn a_hint_in_or_of_an_authored_frame_delivers_its_file_without_evidence() {
    let frame = r#"<iframe src="../../frame.html"></iframe>"#;
    let hinted_frame = r#"<link rel="prefetch" href="../../frame.html">"#;
    let hint = r#"<link rel="preload" as="image" href="image.svg">"#;
    let image = r#"<img src="image.svg">"#;
    for (screen, body, changed) in [
        (frame, hint.to_owned(), &[][..]),
        (hinted_frame, image.to_owned(), &[]),
        (frame, [hint, image].concat(), &["home"]),
        (frame, [image, hint].concat(), &["home"]),
    ] {
        let fixture = Fixture::new(&[
            (
                "specs/home.screen.html",
                &format!("---\ntitle: Home\n---\n{screen}"),
            ),
            ("frame.html", &body),
            ("image.svg", "before"),
        ]);
        fixture.edit("image.svg", "after");
        let result = fixture.compare().unwrap();
        assert_eq!(result.snapshot.changed_entries, changed, "{screen}: {body}");
        let route = result.after.plans().keys().next().unwrap();
        let closure = result.after.closure(route).unwrap();
        assert!(closure.files.contains("image.svg"), "{screen}: {body}");
    }
}
