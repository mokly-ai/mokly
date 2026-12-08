//! Assembly consumes only the injected generation, source closure, package inventory, and the
//! views that a head-only pass wrote.

use std::io::Cursor;
use std::path::Path;
use std::sync::Arc;

use mokly_graph::types::RenderGenerationMock;
use mokly_model::canonical;
use mokly_model::namespace;
use mokly_model::output::ownership::Ownership;
use mokly_model::output::validation::{MARKER, digest};
use mokly_model::readers;
use mokly_source_interface::stream::{OpenedSource, SourceStream};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::assembly_support::{
    assembler, config, empty_assembler, graph_with_catalogue, graph_with_public_files, head_output,
    plan, prepared, request,
};
use crate::assembly::{Assembler, CatalogueAssembler};
use crate::assembly_pass::{PassChanges, ViewOutput};
use crate::error::{Error, InternalError};
use crate::fingerprint::CapturedTree;
use crate::stage_support::{active, writer, writer_with_stream, writer_without_files};

const ASSET: &str = "image.svg";
const ASSET_BYTES: &[u8] = b"<svg>before</svg>";

#[test]
fn builds_complete_current_bytes_from_a_mocked_generation_without_disk_access() {
    let graph = Arc::new(graph_with_catalogue(prepared()));
    let assembler: &dyn Assembler = &assembler();
    let (stage, writes) = writer(active());
    let output = assembler
        .assemble_pass(
            request(&config(), graph.as_ref()),
            head_output(stage, graph.clone()),
            PassChanges::Disabled,
        )
        .unwrap();
    assert_eq!(output.directory, Path::new("/repo/site"));
    let writes = writes.lock().unwrap();
    let files = writes.sorted();
    assert_eq!(files["index.html"], files["view/home/index.html"]);
    assert_eq!(files["404.html"], files["index.html"]);
    let index =
        readers::index(std::str::from_utf8(files["mokly-viewer/index.json"]).unwrap()).unwrap();
    let detail =
        readers::detail(std::str::from_utf8(files["mokly-viewer/entries/home.json"]).unwrap())
            .unwrap();
    let deployment =
        readers::deployment(std::str::from_utf8(files["mokly-viewer/deployment.json"]).unwrap())
            .unwrap();
    assert_eq!(detail.detail_id, index.pages[0].entry.detail_id);
    assert_eq!(deployment.deployment_id, index.deployment_id);
    assert_eq!(deployment.schema_version, 1);
    assert_eq!(
        std::str::from_utf8(files["mokly-viewer/deployment.json"]).unwrap(),
        format!(
            "{{\"deploymentId\":\"{}\",\"schemaVersion\":1}}\n",
            index.deployment_id
        )
    );
    assert_eq!(index.revision, 0);
    let ownership = Ownership::parse(files[".mokly-export-artifact"]).unwrap();
    assert!(
        ownership
            .files
            .iter()
            .any(|entry| entry.path == "mokly-viewer/deployment.json")
    );
    assert_eq!(ownership.files.len() + 1, files.len());

    let mut zeroed = index.clone();
    zeroed.deployment_id = "0".repeat(64);
    let mut hashes: Vec<_> = files
        .iter()
        .filter(|(path, _)| {
            **path != ".mokly-export-artifact" && **path != "mokly-viewer/deployment.json"
        })
        .map(|(path, bytes)| {
            let canonical = if *path == "mokly-viewer/index.json" {
                canonical::to_string(&zeroed).unwrap().into_bytes()
            } else {
                bytes.to_vec()
            };
            ((*path).to_owned(), digest(&canonical))
        })
        .collect();
    hashes.sort_by(|left, right| left.0.encode_utf16().cmp(right.0.encode_utf16()));
    assert_eq!(
        index.deployment_id,
        digest(canonical::to_string(&hashes).unwrap().as_bytes())
    );
}

#[test]
fn rejects_an_empty_catalogue_before_output() {
    let mut catalogue = prepared();
    catalogue.model.entries.clear();
    let graph = Arc::new(Unimock::new(
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
    ));
    let error = empty_assembler()
        .assemble_pass(
            request(&config(), graph.as_ref()),
            ViewOutput::head_only(writer_without_files(Unimock::new(())), graph.clone()),
            PassChanges::Disabled,
        )
        .unwrap_err();
    assert!(matches!(error, Error::Empty));
}

#[test]
fn a_pass_that_wrote_fewer_views_than_planned_fails_instead_of_writing_a_partial_catalogue() {
    let graph = Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared()),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plan(0)),
    )));
    let (stage, writes) = writer(active());
    let error = empty_assembler()
        .assemble_pass(
            request(&config(), graph.as_ref()),
            ViewOutput::head_only(stage, graph.clone()),
            PassChanges::Disabled,
        )
        .unwrap_err();
    assert!(
        matches!(&error, Error::Internal(InternalError::IncompleteDocuments)),
        "{error:?}"
    );
    assert!(!writes.lock().unwrap().sorted().contains_key(MARKER));
}

#[test]
fn rejects_a_current_index_above_the_output_file_limit() {
    let mut catalogue = prepared();
    catalogue.model.entries[0].metadata.description = "a".repeat(64 * 1024 * 1024);
    let graph = Arc::new(graph_with_catalogue(catalogue));
    let result = assembler().assemble_pass(
        request(&config(), graph.as_ref()),
        head_output(writer(active()).0, graph.clone()),
        PassChanges::Disabled,
    );
    assert!(matches!(
        result,
        Err(Error::TooLarge { path }) if path == namespace::viewer("index.json")
    ));
}

#[test]
fn streams_public_file_bytes_into_the_stage_and_records_their_digest() {
    let assembler = public_assembler(ASSET_BYTES);
    let graph = Arc::new(graph_with_public_files(prepared(), [ASSET.into()].into()));
    let (stage, writes) = writer_with_stream(active());
    let output = assembler
        .assemble_pass(
            request(&config(), graph.as_ref()),
            head_output(stage, graph.clone()),
            PassChanges::Disabled,
        )
        .unwrap();

    let writes = writes.lock().unwrap();
    assert_eq!(writes.streamed, ["static/image.svg"]);
    assert_eq!(writes.sorted()["static/image.svg"], ASSET_BYTES);
    let entry = output
        .ownership
        .files
        .iter()
        .find(|entry| entry.path == "static/image.svg")
        .unwrap();
    assert_eq!(entry.size, 17);
    assert_eq!(
        entry.sha256,
        "cc29f15bbf1ba394b77d24082ab5df9c29faf1418b8067f8764aef4ad0ae0974"
    );
}

#[test]
fn rejects_a_public_file_changed_since_its_first_read() {
    let assembler = public_assembler(b"<svg>edited</svg>");
    let graph = Arc::new(graph_with_public_files(prepared(), [ASSET.into()].into()));
    let (stage, writes) = writer_with_stream(active());
    let result = assembler.assemble_pass(
        request(&config(), graph.as_ref()),
        head_output(stage, graph.clone()),
        PassChanges::Disabled,
    );

    assert!(
        matches!(result, Err(Error::InputsChanged { path }) if path == Path::new("/repo/image.svg"))
    );
    assert!(!writes.lock().unwrap().sorted().contains_key(MARKER));
}

fn public_assembler(bytes: &'static [u8]) -> CatalogueAssembler {
    let tree = Arc::new(CapturedTree::new(Arc::new(Unimock::new((
        SourceTreeMock::project
            .some_call(matching!((path) if *path == Path::new("/repo/site")))
            .returns(Ok(None)),
        SourceTreeMock::project
            .some_call(matching!((path) if *path == Path::new("/repo/image.svg")))
            .returns(Ok(Some(Node {
                identity: "/repo/image.svg".into(),
                kind: FileKind::File,
                lexical_kind: FileKind::File,
            }))),
        SourceTreeMock::read_public
            .some_call(matching!((path) if *path == Path::new("/repo/image.svg")))
            .returns(Ok(ASSET_BYTES.to_vec())),
        SourceTreeMock::open_stream
            .some_call(matching!((path) if *path == Path::new("/repo/image.svg")))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Box::new(OpenedSource {
                    reader: Box::new(Cursor::new(bytes)),
                    length: bytes.len() as u64,
                }) as Box<dyn SourceStream>)
            })),
    )))));
    tree.read_public(Path::new("/repo/image.svg")).unwrap();
    CatalogueAssembler { tree }
}
