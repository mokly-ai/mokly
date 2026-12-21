//! Assembly consumes only the injected generation, source closure, and package inventory.

use std::cell::RefCell;
use std::io::Cursor;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_graph::types::RenderGenerationMock;
use mokly_model::canonical;
use mokly_model::detail_encoding::EncodeError;
use mokly_model::fixed;
use mokly_model::namespace;
use mokly_model::output::ownership::Ownership;
use mokly_model::output::validation::{MARKER, digest};
use mokly_model::readers;
use mokly_source_interface::stream::{OpenedSource, SourceStream};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::assembly_support::{
    assembler, config, empty_assembler, graph_with_catalogue, graph_with_public_files, prepared,
    request,
};
use crate::assembly::{Assembler, CatalogueAssembler};
use crate::error::Error;
use crate::fingerprint::CapturedTree;
use crate::stage_support::{active, writer, writer_with_stream, writer_without_files};

const ASSET: &str = "image.svg";
const ASSET_BYTES: &[u8] = b"<svg>before</svg>";

#[test]
fn builds_complete_current_bytes_from_a_mocked_generation_without_disk_access() {
    let graph = graph_with_catalogue(prepared());
    let assembler: &dyn Assembler = &assembler();
    let (stage, writes) = writer(active());
    let output = assembler
        .assemble(request(&config(), &graph), stage, None)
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
    assert_eq!(detail.detail_id(), index.pages[0].detail_id);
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
    let graph = Unimock::new(
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
    );
    let error = empty_assembler()
        .assemble(
            request(&config(), &graph),
            writer_without_files(Unimock::new(())),
            None,
        )
        .unwrap_err();
    assert!(matches!(error, Error::Empty));
}

#[test]
fn rejects_a_current_index_above_the_output_file_limit() {
    let mut catalogue = prepared();
    catalogue.model.entries[0].metadata.title = "a".repeat(64 * 1024 * 1024);
    let graph = graph_with_catalogue(catalogue);
    let result = assembler().assemble(request(&config(), &graph), writer(active()).0, None);
    assert!(matches!(
        result,
        Err(Error::TooLarge { path }) if path == namespace::viewer("index.json")
    ));
}

#[test]
fn rejects_a_current_family_above_the_output_file_limit_with_its_path() {
    let mut catalogue = prepared();
    catalogue.model.entries[0].metadata.description = "a".repeat(64 * 1024 * 1024);
    let graph = graph_with_catalogue(catalogue);
    let result = assembler().assemble(request(&config(), &graph), writer(active()).0, None);
    assert!(
        matches!(
            &result,
            Err(Error::FamilyTooLarge {
                source: EncodeError::TooLarge { path }
            }) if path == "home"
        ),
        "{result:?}"
    );
}

#[test]
fn reports_a_detail_size_warning_when_assembling_a_large_page() {
    let mut catalogue = prepared();
    catalogue.model.entries[0].metadata.description = "a".repeat(32 * 1024 * 1024);
    let graph = graph_with_catalogue(catalogue);
    let config = config();
    let warnings = RefCell::new(Vec::new());
    let mut assembly = request(&config, &graph);
    let record_warning = |warning| warnings.borrow_mut().push(warning);
    assembly.warnings = &record_warning;
    assembler()
        .assemble(assembly, writer(active()).0, None)
        .unwrap();
    assert_eq!(
        warnings.into_inner(),
        [Warning {
            code: "detail-size",
            subject: WarningSubject::Entry("home".into()),
            message: fixed!("Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.").into(),
        }]
    );
}

#[test]
fn streams_public_file_bytes_into_the_stage_and_records_their_digest() {
    let assembler = public_assembler(ASSET_BYTES);
    let graph = graph_with_public_files(prepared(), [ASSET.into()].into());
    let (stage, writes) = writer_with_stream(active());
    let output = assembler
        .assemble(request(&config(), &graph), stage, None)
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
    let graph = graph_with_public_files(prepared(), [ASSET.into()].into());
    let (stage, writes) = writer_with_stream(active());
    let result = assembler.assemble(request(&config(), &graph), stage, None);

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
