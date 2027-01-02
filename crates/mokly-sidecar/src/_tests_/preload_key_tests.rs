//! A key holds as long as its side gives the same digest.

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use super::{PreloadKey, PreloadStateMock};

/// A side that gives these digests, one for each question.
fn side(digests: &'static [Option<&'static str>]) -> Arc<Unimock> {
    let mut digests = digests.iter();
    let digests = std::sync::Mutex::new(move || digests.next().unwrap().map(str::to_owned));
    let answer = move |_: &Unimock| (digests.lock().unwrap())();
    let clause = PreloadStateMock::digest.each_call(matching!());
    Arc::new(Unimock::new(clause.answers_arc(Arc::new(answer))))
}

#[test]
fn a_key_keeps_its_digest_and_tells_when_the_side_has_another_one() {
    let key = PreloadKey::new(side(&[Some("first"), Some("first"), Some("edit")]));
    assert_eq!(key.digest(), Some("first"));
    assert!(key.holds());
    assert!(!key.holds());
}

#[test]
fn a_side_without_such_a_module_has_no_digest_until_it_gets_one() {
    let key = PreloadKey::new(side(&[None, None, Some("edit")]));
    assert_eq!(key.digest(), None);
    assert!(key.holds());
    assert!(!key.holds());
}
