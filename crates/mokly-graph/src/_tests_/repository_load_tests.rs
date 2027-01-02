//! A base takes a head document only when it holds the repository files that the render loaded.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use mokly_catalogue::diagnostic::{STORY_RENDER_FAILED, Warning, WarningSubject};
use mokly_html::composition::Composed;
use mokly_html::error::HtmlError;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use super::build_cache_tests::{composed, composed_side};
use crate::base_files::base_files_tests::{base, files};
use crate::cache::MemoryCache;
use crate::cache_handle::RenderCacheHandle;
use crate::session::Session;
use crate::types::RenderGeneration;

const HEAD: &str = "<p>late: two</p>";
const BASE: &str = "<p>late: one</p>";
const LATE: &str = "packages/late/index.js";

pub(crate) fn loads(files: &[(&str, &str)]) -> BTreeMap<String, String> {
    files
        .iter()
        .map(|(file, digest)| ((*file).into(), (*digest).into()))
        .collect()
}

fn loaded(markup: &str, digest: &str) -> Composed {
    Composed {
        repository_loads: loads(&[(LATE, digest)]),
        ..composed(markup)
    }
}

/// A failed story. A digest without text marks a file that the base got no equal code for.
fn failed_story(digest: &str) -> Composed {
    Composed {
        warnings: vec![Warning {
            code: STORY_RENDER_FAILED,
            subject: WarningSubject::Route("card.html".into()),
            message: MessageText::new().input("could not render"),
        }],
        ..loaded(BASE, digest)
    }
}

fn cache() -> RenderCacheHandle {
    RenderCacheHandle::new(Arc::new(MemoryCache::new(1024 * 1024, 512 * 1024)))
}

fn read(session: &Session) -> Vec<u8> {
    let route = session.plans().keys().next().unwrap();
    session.render(route).unwrap().bytes.clone()
}

#[test]
fn a_base_takes_the_head_document_when_it_holds_the_loaded_bytes() {
    let cache = cache();
    let (head, _) = composed_side(&cache, || Ok(loaded(HEAD, "two")));
    let (side, renders) = composed_side(&cache.for_base(files(&[(LATE, "two")])), || {
        Ok(loaded(BASE, "one"))
    });

    assert_eq!(read(&head), read(&side));
    assert_eq!(renders.load(Ordering::Relaxed), 0);
}

#[test]
fn each_base_of_a_vite_catalogue_keeps_its_own_document() {
    let cache = cache();
    let (head, _) = composed_side(&cache, || Ok(loaded(HEAD, "two")));
    let current = read(&head);
    // The first base lacks the file, and its render says nothing about that.
    let (earlier, earlier_renders) = composed_side(&cache.for_base(base(&[], Some(1))), || {
        Ok(composed("<p>late: none</p>"))
    });
    let (later, later_renders) =
        composed_side(&cache.for_base(base(&[(LATE, "one")], Some(2))), || {
            Ok(loaded(BASE, "one"))
        });

    for _ in 0..3 {
        for (side, markup) in [(&earlier, "late: none"), (&later, "late: one")] {
            let own = String::from_utf8(read(side)).unwrap();
            assert!(own.contains(markup), "{own}");
        }
    }
    assert_eq!(read(&head), current);
    assert_eq!(earlier_renders.load(Ordering::Relaxed), 1);
    assert_eq!(later_renders.load(Ordering::Relaxed), 1);
}

#[test]
fn a_base_without_a_loaded_file_renders_and_falls_back_to_the_head_document() {
    let failure = || {
        Err(HtmlError::FragmentUnavailable {
            handle: "page".into(),
        })
    };
    let cache = cache();
    let (head, _) = composed_side(&cache, || Ok(loaded(HEAD, "two")));
    let current = read(&head);

    let (built, _) = composed_side(&cache.for_base(files(&[])), || Ok(composed(BASE)));
    let own = String::from_utf8(read(&built)).unwrap();
    assert!(own.contains(BASE), "{own}");

    let cache = self::cache();
    let (head, _) = composed_side(&cache, || Ok(loaded(HEAD, "two")));
    assert_eq!(read(&head), current);
    let (broken, _) = composed_side(&cache.for_base(files(&[])), failure);
    assert_eq!(read(&broken), current);
    let (changed, _) = composed_side(&cache.for_base(files(&[(LATE, "one")])), failure);
    let route = changed.plans().keys().next().unwrap();
    changed.render(route).unwrap_err();
}

/// A thrown error of a page, located as in an entry, with the files that the base loaded for it.
fn thrown(files: &[(&str, &str)]) -> HtmlError {
    let error = HtmlError::Runtime {
        source: RuntimeDiagnostic {
            code: RuntimeCode::Render,
            message: MessageText::new().input("could not render"),
        },
    };
    HtmlError::Route {
        route: "card.html".into(),
        source: Box::new(error.with_loads(loads(files))),
    }
}

#[test]
fn a_failed_base_render_keeps_its_own_result_when_the_base_got_other_code() {
    let base = |compose: fn() -> mokly_html::error::Result<Composed>| {
        let cache = cache();
        let (head, _) = composed_side(&cache, || Ok(loaded(HEAD, "two")));
        read(&head);
        composed_side(&cache.for_base(files(&[])), compose).0
    };

    for failed in [|| Ok(failed_story("")), || Ok(failed_story("one"))] {
        let own = String::from_utf8(read(&base(failed))).unwrap();
        assert!(own.contains(BASE), "{own}");
    }
    for failed in [
        || Err(thrown(&[(LATE, "")])),
        || Err(thrown(&[(LATE, "one")])),
    ] {
        let broken = base(failed);
        let route = broken.plans().keys().next().unwrap();
        let error = broken.render(route).unwrap_err();
        assert!(format!("{error:?}").contains("could not render"));
    }

    for failed in [
        || Ok(failed_story("two")),
        || Err(thrown(&[(LATE, "two")])),
        || Err(thrown(&[("packages/other/index.js", "one")])),
        || Err(thrown(&[])),
    ] {
        let shown = String::from_utf8(read(&base(failed))).unwrap();
        assert!(shown.contains(HEAD), "{shown}");
    }
}
