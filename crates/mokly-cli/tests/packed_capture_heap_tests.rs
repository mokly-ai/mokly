//! Packed comparison inputs account for the blocks that mimalloc retains.

use std::alloc::{GlobalAlloc, Layout};
use std::cell::Cell;
use std::mem;
use std::sync::Arc;

use libmimalloc_sys::mi_usable_size;
use mimalloc::MiMalloc;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_compare::comparison_types::Comparison;
use mokly_graph::allocation::block_bytes;
use mokly_graph::cache::Artifact;
use mokly_graph::closure::Closure;
use mokly_graph::collection_input::EncodedComparisonDocument;
use mokly_graph::document_codec::EncodedView;
use mokly_graph::packed_closure::PackedClosure;
use mokly_graph::packed_view::PackedView;
use mokly_graph::resource_reach::ResourceReach;
use mokly_graph::types::{
    ComparisonDocument, RenderGeneration, RenderGenerationMock, RenderSummary,
};
use mokly_html::composition::Composed;
use mokly_html::links::Reference;
use mokly_model::element_map::{
    ElementMapV1, ElementRow, FNV1A_OFFSET_BASIS, extend_tag_checksum, tag_digest,
};
use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props::{ComponentWireValue, StringTag};
use mokly_model::{canonical, versions};
use unimock::{MockFn, Unimock, matching};

thread_local! {
    static FREED_BYTES: Cell<Option<usize>> = const { Cell::new(None) };
}

struct CountingAllocator;

#[global_allocator]
static ALLOCATOR: CountingAllocator = CountingAllocator;

// SAFETY: All allocation operations forward their arguments to MiMalloc.
unsafe impl GlobalAlloc for CountingAllocator {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        // SAFETY: The caller supplies a valid allocation layout.
        unsafe { MiMalloc.alloc(layout) }
    }

    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        // SAFETY: The caller supplies a valid allocation layout.
        unsafe { MiMalloc.alloc_zeroed(layout) }
    }

    unsafe fn realloc(&self, pointer: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        // SAFETY: The caller supplies a live MiMalloc allocation and a valid new size.
        unsafe { MiMalloc.realloc(pointer, layout, new_size) }
    }

    unsafe fn dealloc(&self, pointer: *mut u8, layout: Layout) {
        let _ = FREED_BYTES.try_with(|count| {
            if let Some(bytes) = count.get() {
                // SAFETY: The MiMalloc allocation is live until the deallocation below.
                let usable = unsafe { mi_usable_size(pointer.cast()) };
                count.set(Some(bytes.saturating_add(usable)));
            }
        });
        // SAFETY: The caller supplies a live MiMalloc allocation and its layout.
        unsafe { MiMalloc.dealloc(pointer, layout) }
    }
}

#[test]
fn packed_capture_inputs_free_no_more_heap_than_their_charge() {
    let mut artifact = artifact();
    let document = artifact.document.take();
    let encoded = EncodedView::encode(&artifact).unwrap();
    let payload_len = encoded.bytes();
    let exact_heap = block_bytes(payload_len) + block_bytes(artifact.content_type.len());
    let encoded_heap = freed_bytes(encoded);
    assert!(
        encoded_heap > exact_heap,
        "fixture must have an oversized encoded payload: {encoded_heap} <= {exact_heap} bytes"
    );

    artifact.document = document;
    let without_map = EncodedView::encode(&artifact).unwrap();
    assert_eq!(without_map.bytes(), payload_len);
    artifact.elements = Some(element_map());
    let with_map = EncodedView::encode(&artifact).unwrap();
    for encoded in [without_map, with_map] {
        let encoded_bytes = encoded.bytes();
        let view = PackedView::pack(encoded).unwrap();
        assert_eq!(view.bytes(), encoded_bytes);
        let charged_view_heap = view.retained_bytes() - mem::size_of_val(&view);
        let view_heap = freed_bytes(view);
        assert!(
            view_heap <= charged_view_heap,
            "packed view freed {view_heap} heap bytes with a charge of {charged_view_heap}"
        );
    }

    let closure = PackedClosure::pack(closure()).unwrap();
    let charged_closure_heap = closure.retained_bytes() - mem::size_of_val(&closure);
    let closure_heap = freed_bytes(closure);
    assert!(
        closure_heap <= charged_closure_heap,
        "packed closure freed {closure_heap} heap bytes with a charge of {charged_closure_heap}"
    );
}

#[test]
fn one_view_capture_frees_no_more_heap_than_its_charge() {
    let source: Arc<dyn RenderGeneration> = Arc::new(Unimock::new((
        RenderGenerationMock::comparison_capture
            .some_call(matching!())
            .returns(None),
        RenderGenerationMock::collect_comparison
            .some_call(matching!(_))
            .answers(&|_, collector| {
                let route = "home/index.html";
                let summary = RenderSummary {
                    documents: 1,
                    ..Default::default()
                };
                collector.summary(&summary);
                let mut artifact = artifact();
                artifact.elements = Some(element_map());
                let input = EncodedComparisonDocument::encode(
                    route,
                    ComparisonDocument {
                        artifact: Arc::new(artifact),
                        closure: closure(),
                    },
                    collector.encoder().as_ref(),
                )?;
                collector.collect(route, input)?;
                Ok(summary)
            }),
        RenderGenerationMock::resource_routes
            .some_call(matching!())
            .returns(vec![]),
    )));
    // Keep the source alive so its allocations stay outside the measurement.
    let captured = Unimock::new(()).capture_head(source.clone()).unwrap();
    let retained_bytes = {
        let info = captured.comparison_capture().unwrap();
        assert_eq!(info.views, 1);
        info.retained_bytes
    };
    let heap = freed_bytes(captured);
    assert!(
        heap <= retained_bytes,
        "one-view capture freed {heap} heap bytes with a charge of {retained_bytes}"
    );
}

fn freed_bytes<T>(value: T) -> usize {
    FREED_BYTES.with(|count| {
        count.set(Some(0));
        drop(value);
        count.replace(None).unwrap()
    })
}

fn random_bytes(mut seed: u32) -> impl Iterator<Item = u8> {
    std::iter::repeat_with(move || {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        seed as u8
    })
}

fn element_map() -> Arc<[u8]> {
    let id = random_bytes(0x1234_5678)
        .take(96 * 1024)
        .map(|byte| char::from(b'a' + byte % 26))
        .collect();
    canonical::to_string(&ElementMapV1 {
        schema_version: versions::ELEMENT_MAP,
        count: 1,
        tag_checksum: extend_tag_checksum(FNV1A_OFFSET_BASIS, tag_digest("p")),
        strings: vec!["p".into(), id],
        regions: vec![],
        rows: vec![ElementRow(
            0,
            0,
            None,
            None,
            Some(1),
            None,
            None,
            FNV1A_OFFSET_BASIS,
        )],
    })
    .unwrap()
    .into_bytes()
    .into()
}

fn artifact() -> Artifact {
    Artifact {
        elements: None,
        bytes: random_bytes(0x8765_4321).take(132 * 1024).collect(),
        content_type: "text/html; charset=utf-8".into(),
        fragment: None,
        document: Some(Composed {
            tree: vec![],
            usage: CatalogueUsage::Ready {
                instances: vec![ComponentInstanceRecord {
                    key: "card-1".into(),
                    id: "first-card".into(),
                    component_id: "card".into(),
                    owner: ComponentInputOwner::Entry,
                    slot_key: None,
                    order: 0,
                    props: [(
                        "title".into(),
                        ComponentWireValue::String(StringTag::Value, "First card".into()),
                    )]
                    .into(),
                    props_key: "first-card-props".into(),
                    source: None,
                }],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![Warning {
                code: "capture-heap-document",
                subject: WarningSubject::Entry("home".into()),
                message: "Document warning in the capture".into(),
            }],
            resources: vec!["assets/card.css".into()],
            components: vec!["card".into()],
            links: vec![Reference {
                source_route: "home/index.html".into(),
                target: "card/index.html".into(),
                fragment: Some("title".into()),
            }],
        }),
    }
}

fn closure() -> Closure {
    let owner = EvidenceOwner::Component {
        path: "components/card".into(),
    };
    Closure {
        warnings: vec![Warning {
            code: "capture-heap-closure",
            subject: WarningSubject::Route("home/index.html".into()),
            message: "Resource warning in the capture".into(),
        }],
        files: ["assets/card.css".into(), "assets/card.svg".into()].into(),
        edges: [("assets/card.css".into(), vec!["assets/card.svg".into()])].into(),
        evidence: vec![ResourceEvidence {
            path: "assets/card.svg".into(),
            owner: owner.clone(),
        }],
        references: vec![ResourceReach {
            path: "assets/card.svg".into(),
            owner,
            instance_key: Some("card-1".into()),
            source: "assets/card.css".into(),
            url: "./card.svg".into(),
        }],
    }
}
