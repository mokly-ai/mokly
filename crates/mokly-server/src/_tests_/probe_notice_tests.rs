//! A probe notice that the publisher took reaches the catalogue that a rebuild installs.

use std::sync::{Arc, OnceLock, Weak};

use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::backend::DocumentsMock;
use crate::detail_encoding::{DetailEncoder, DetailEncoderMock, EncodedDetails};
use crate::evidence;
use crate::probe_completion::ProbeCompletions;
use crate::publication::{PublicationWriter, Publications, SharedPublication};
use crate::publication_support::{ready, snapshot};

const ROUTE: &str = "screen-0/index.mobile.html";

#[test]
fn a_replacement_during_a_probe_publication_still_gets_the_refusal() {
    let probes = Arc::new(ProbeCompletions::default());
    let documents = || {
        Arc::new(Unimock::new((
            DocumentsMock::probe_completions
                .each_call(matching!())
                .returns(Some(probes.clone())),
            DocumentsMock::probe_usage
                .each_call(matching!(_))
                .returns(Some(Arc::new(CatalogueUsage::Unavailable))),
        )))
    };
    let origin = evidence::complete(
        &snapshot(1, documents()),
        [&(ROUTE.to_owned(), ready())],
        &EncodedDetails,
    )
    .unwrap()
    .unwrap();
    let mut replacement = origin.at_revision(origin.index.revision + 1);
    let next = Arc::make_mut(&mut replacement);
    Arc::make_mut(&mut next.generation).documents = documents();

    let writer = Arc::new(OnceLock::<Weak<SharedPublication>>::new());
    let mut shared = SharedPublication::new(origin);
    shared.encoder = Arc::new(Unimock::new(
        DetailEncoderMock::encode
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let writer = writer.clone();
                let replacement = replacement.clone();
                move |_, members, documents| {
                    writer
                        .get()
                        .unwrap()
                        .upgrade()
                        .unwrap()
                        .replace(replacement.clone());
                    EncodedDetails.encode(members, documents)
                }
            })),
    ));
    let shared = Arc::new(shared);
    writer.set(Arc::downgrade(&shared)).unwrap();
    probes.record(ROUTE, || {});
    shared.completed_probes().unwrap();

    let published = shared.current();
    assert!(Arc::ptr_eq(&published.documents, &replacement.documents));
    assert_eq!(
        published.details["screen-0"].views[0].usage,
        CatalogueUsage::Unavailable
    );
}
