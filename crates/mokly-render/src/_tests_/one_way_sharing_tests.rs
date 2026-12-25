//! A base runtime of Serve reuses head renders and never supplies a head read.

use std::sync::mpsc::TryRecvError;
use std::time::Duration;

use mokly_graph::document_store::DocumentStore;
use mokly_graph::types::RenderGeneration;

use support::{Serve, base_of, compiled, generation, head, memory};

#[path = "one_way_sharing_support.rs"]
mod support;

const ROUTE: &str = "page/index.html";
const HEAD: &str = "working tree";
const BASE: &str = "historical tree";

#[test]
fn an_early_base_render_cannot_supply_a_later_head_request() {
    let (runtime, renders) = head(memory(), None);
    let head = generation(&runtime, HEAD, "");
    let base = generation(&base_of(&runtime), BASE, "");
    assert_eq!(head.plans()[ROUTE].key, base.plans()[ROUTE].key);

    {
        let early = base.prefetch_comparison().unwrap();
        assert!(early.is_some());
        assert_eq!(
            renders.recv_timeout(Duration::from_secs(30)).as_deref(),
            Ok(BASE)
        );
    }
    assert!(page(base.as_ref()).contains(BASE));
    assert!(page(head.as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Ok(HEAD.into()));

    assert!(page(base.as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Err(TryRecvError::Empty));
}

#[test]
fn a_different_base_document_reuses_the_head_fragment_and_never_supplies_one() {
    let (runtime, renders) = head(memory(), None);
    let base = base_of(&runtime);
    let head = generation(&runtime, HEAD, "now");
    let early = generation(&base, BASE, "before");
    let late = generation(&base, BASE, "long before");
    let key = |side: &dyn RenderGeneration| side.plans()[ROUTE].key.clone();
    assert_ne!(key(early.as_ref()), key(head.as_ref()));
    assert_ne!(key(late.as_ref()), key(head.as_ref()));
    assert_ne!(key(late.as_ref()), key(early.as_ref()));

    assert!(page(early.as_ref()).contains(BASE));
    assert_eq!(renders.try_recv(), Ok(BASE.into()));
    assert!(page(head.as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Ok(HEAD.into()));

    assert!(page(late.as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Err(TryRecvError::Empty));
}

#[test]
fn a_restarted_head_never_reads_a_stored_base_document_and_a_base_reads_the_stored_head_first() {
    let temporary = tempfile::tempdir().unwrap();
    let directory = temporary.path().canonicalize().unwrap().join("cache");

    let serve = Serve::start(&directory);
    let base = generation(&base_of(&serve.runtime), BASE, "");
    assert!(page(base.as_ref()).contains(BASE));
    assert_eq!(serve.renders.try_recv(), Ok(BASE.into()));
    serve.stop(1);

    let serve = Serve::start(&directory);
    let base = generation(&base_of(&serve.runtime), BASE, "");
    assert_eq!(base.uncached_documents(), Vec::<String>::new());
    assert!(page(base.as_ref()).contains(BASE));
    assert_eq!(serve.renders.try_recv(), Err(TryRecvError::Empty));
    let head = generation(&serve.runtime, HEAD, "");
    assert!(page(head.as_ref()).contains(HEAD));
    assert_eq!(serve.renders.try_recv(), Ok(HEAD.into()));
    serve.stop(1);

    let serve = Serve::start(&directory);
    let base = generation(&base_of(&serve.runtime), BASE, "");
    assert!(page(base.as_ref()).contains(HEAD));
    let head = generation(&serve.runtime, HEAD, "");
    assert!(page(head.as_ref()).contains(HEAD));
    assert_eq!(serve.renders.try_recv(), Err(TryRecvError::Empty));
    serve.stop(0);
}

#[test]
fn a_restarted_base_lists_no_early_work_for_a_stored_head_document() {
    let temporary = tempfile::tempdir().unwrap();
    let directory = temporary.path().canonicalize().unwrap().join("cache");

    let serve = Serve::start(&directory);
    let head = generation(&serve.runtime, HEAD, "");
    assert!(page(head.as_ref()).contains(HEAD));
    serve.stop(1);

    let serve = Serve::start(&directory);
    let base = generation(&base_of(&serve.runtime), BASE, "");
    assert_eq!(base.uncached_documents(), Vec::<String>::new());
    let reads = serve.store.stats();
    assert_eq!((reads.hits, reads.misses), (0, 0));
    assert!(page(base.as_ref()).contains(HEAD));
    assert_eq!(serve.renders.try_recv(), Err(TryRecvError::Empty));
    serve.stop(0);
}

#[test]
fn a_stored_document_that_only_the_base_compilation_may_read_never_reaches_the_head() {
    let temporary = tempfile::tempdir().unwrap();
    let directory = temporary.path().canonicalize().unwrap().join("cache");

    let serve = Serve::start(&directory);
    let earlier = compiled(&serve.runtime, BASE, "", "earlier");
    assert!(page(earlier.as_ref()).contains(BASE));
    serve.stop(1);

    let serve = Serve::start(&directory);
    let base = compiled(&base_of(&serve.runtime), "unused", "", "earlier");
    let head = compiled(&serve.runtime, HEAD, "", "later");
    assert_eq!(head.plans()[ROUTE].key, base.plans()[ROUTE].key);
    assert!(page(base.as_ref()).contains(BASE));
    assert_eq!(serve.renders.try_recv(), Err(TryRecvError::Empty));
    assert!(page(head.as_ref()).contains(HEAD));
    assert_eq!(serve.renders.try_recv(), Ok(HEAD.into()));
    serve.stop(1);
}

fn page(generation: &dyn RenderGeneration) -> String {
    String::from_utf8(generation.render(ROUTE).unwrap().bytes.clone()).unwrap()
}
