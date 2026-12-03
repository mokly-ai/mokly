//! Keep the equal before files that copied public documents load in frames.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_model::review_affected::ReviewSide;

use crate::comparison_facts::DocumentFacts;
use crate::comparison_files::{generated_snapshot_path, write_before};
use crate::stage_support::{Writes, active, writer, writer_with_spill_limit};
use crate::stage_writer::StageWriter;

use super::marker_support::{classified, generation_with_public_files};
use super::marker_tests::assert_marker_and_retention;
use super::support::comparison;

const SPLIT_LIMIT: usize = 120;
const TOPIC: &str = "topic/index.html";
const CHILD: &str = "topic/child/index.html";
const EMBED: &[u8] = b"<iframe src='mokly-generated/topic/index.html'></iframe>";
const XML_EMBED: &[u8] = br#"<h:html xmlns:h="http://www.w3.org/1999/xhtml"><h:body><h:iframe src="mokly-generated/topic/index.html"/></h:body></h:html>"#;

#[test]
fn public_wrappers_resolve_directory_and_padded_embed_addresses() {
    assert_retained([
        (
            "trailing.HTML",
            b"<iframe src='mokly-generated/topic/'></iframe>",
            &[TOPIC],
        ),
        (
            "redirect.HTML",
            b"<iframe src='mokly-generated/topic'></iframe>",
            &[TOPIC],
        ),
        (
            "padded.HTML",
            b"<iframe src=' \t mokly-generated/topic/index.html \n '></iframe>",
            &[TOPIC],
        ),
        (
            "dot.HTML",
            b"<base href='  mokly-generated/topic/  '><iframe src='.'></iframe>",
            &[TOPIC],
        ),
        (
            "wrappers/parent.HTML",
            b"<base href='../mokly-generated/topic/child/'><iframe src='..'></iframe>",
            &[TOPIC],
        ),
        (
            "backslashes.HTML",
            br"<iframe src='mokly-generated\topic\index.html'></iframe>",
            &[TOPIC],
        ),
        (
            "interior-tab.HTML",
            b"<iframe src='mokly-generated/to\tpic/index.html'></iframe>",
            &[TOPIC],
        ),
    ]);
}

#[test]
fn public_wrappers_use_the_bom_and_the_media_type() {
    let text = std::str::from_utf8(EMBED).unwrap();
    let units = std::iter::once(0xfeff).chain(text.encode_utf16());
    let little_endian: Vec<u8> = units.clone().flat_map(u16::to_le_bytes).collect();
    let big_endian: Vec<u8> = units.flat_map(u16::to_be_bytes).collect();
    assert_retained([
        ("utf16le.HTML", &little_endian, &[TOPIC]),
        ("utf16be.HTML", &big_endian, &[TOPIC]),
        ("prefixed.xhtml", XML_EMBED, &[TOPIC]),
        ("prefixed.xml", XML_EMBED, &[TOPIC]),
        ("prefixed.gml", XML_EMBED, &[TOPIC]),
        (
            "self-closed-script.xhtml",
            br#"<html xmlns="http://www.w3.org/1999/xhtml"><head><script/></head><body><iframe src="mokly-generated/topic/index.html"/></body></html>"#,
            &[TOPIC],
        ),
        (
            "self-closed-iframe.xhtml",
            br#"<html xmlns="http://www.w3.org/1999/xhtml"><body><iframe/><iframe src="mokly-generated/topic/index.html"/></body></html>"#,
            &[TOPIC],
        ),
        (
            "foreign-object.svg",
            br#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml"><foreignObject><h:iframe src="mokly-generated/topic/index.html"/></foreignObject></svg>"#,
            &[TOPIC],
        ),
        ("html-fallback.xml", EMBED, &[TOPIC]),
        ("wrapper.unknown-format", EMBED, &[TOPIC]),
    ]);
}

#[test]
fn public_binary_files_do_not_load_frames_from_markup_bytes() {
    assert_retained([
        ("binary.pdf", EMBED, &[]),
        ("binary.zip", EMBED, &[]),
        ("binary.gz", EMBED, &[]),
        ("binary.wasm", EMBED, &[]),
        ("binary.glb", EMBED, &[]),
        ("binary.bin", EMBED, &[]),
    ]);
}

#[test]
fn public_wrappers_keep_only_active_html_embed_sources() {
    assert_retained([
        (
            "srcdoc.HTML",
            br#"<iframe src="mokly-generated/topic/child/index.html" srcdoc="<embed src='mokly-generated/topic/index.html'>"></iframe>"#,
            &[TOPIC],
        ),
        (
            "empty-srcdoc.HTML",
            b"<iframe src='mokly-generated/topic/index.html' srcdoc=''></iframe>",
            &[],
        ),
        (
            "object.HTML",
            br#"<object data="mokly-generated/topic/index.html" srcdoc="<embed src='mokly-generated/topic/child/index.html'>"></object>"#,
            &[TOPIC],
        ),
        (
            "embed.HTML",
            br#"<embed src="mokly-generated/topic/index.html" srcdoc="<embed src='mokly-generated/topic/child/index.html'>">"#,
            &[TOPIC],
        ),
        (
            "frame.HTML",
            br#"<frameset><frame src="mokly-generated/topic/index.html" srcdoc="<embed src='mokly-generated/topic/child/index.html'>"></frameset>"#,
            &[TOPIC],
        ),
        (
            "template.HTML",
            b"<template><iframe src='mokly-generated/topic/index.html'></iframe></template>",
            &[],
        ),
        (
            "foreign.svg",
            br#"<svg xmlns="http://www.w3.org/2000/svg"><iframe src="mokly-generated/topic/index.html"/></svg>"#,
            &[],
        ),
        (
            "external.HTML",
            b"<iframe src=' about:blank '></iframe><iframe src='https://example.com/'></iframe><iframe src='//example.com/'></iframe>",
            &[],
        ),
        (
            "resource.HTML",
            b"<object data='mokly-generated/theme.css'></object>",
            &[],
        ),
    ]);
}

#[test]
fn restores_late_embed_targets_and_removes_the_scratch_directory() {
    let (mut stage, writes) = writer_with_spill_limit(SPLIT_LIMIT);
    assert_marker_and_retention(&mut stage, &writes);
    assert_spill(&writes.lock().unwrap(), 1);
}

#[test]
fn unresolved_local_addresses_keep_all_buffered_and_spilled_documents() {
    let cases: [(&str, &[u8]); 3] = [
        (
            "malformed.HTML",
            b"<iframe src='mokly-generated/%ZZ/index.html'></iframe>",
        ),
        (
            "missing-generated.HTML",
            b"<iframe src='mokly-generated/missing/index.html'></iframe>",
        ),
        (
            "invalid-base.HTML",
            b"<base href='/mokly-generated/topic/'><iframe src='index.html'></iframe>",
        ),
    ];
    let expected = [
        ("spare/index.html", "Spare"),
        (CHILD, "Child"),
        (TOPIC, "Topic"),
        ("unread/index.html", "Unread"),
    ]
    .map(|(route, label)| {
        let html = format!("<html><head></head><body><p>{label}</p></body></html>");
        (route, html)
    });
    let expected = expected
        .each_ref()
        .map(|(route, html)| (*route, html.as_bytes()));
    let mut with_base = expected.to_vec();
    with_base.push((
        "z-base/index.html",
        br#"<html><head><base href="../../../../"></head><body></body></html>"#,
    ));
    let public_cases = cases.map(|file| (Some(file), None, expected.as_slice()));
    let base = (
        None,
        Some(("z-base", "<base href='../../../../'>")),
        with_base.as_slice(),
    );
    for (file, base, expected) in public_cases.into_iter().chain([base]) {
        let (mut stage, writes) = writer_with_spill_limit(SPLIT_LIMIT);
        let root = write_fixture(&mut stage, file.as_slice(), base);
        let writes = writes.lock().unwrap();
        let case = file.map_or("generated base", |(name, _)| name);
        assert_eq!(before_documents(&writes, &root), expected, "{case}");
        assert_spill(&writes, 1);
    }
}

fn assert_retained<const COUNT: usize>(cases: [(&str, &[u8], &[&str]); COUNT]) {
    let actual = cases.map(|(name, bytes, _)| {
        let (mut stage, writes) = writer(active());
        let root = write_fixture(&mut stage, &[(name, bytes)], None);
        let retained = before_documents(&writes.lock().unwrap(), &root)
            .into_iter()
            .map(|(route, _)| route.to_owned())
            .collect::<Vec<_>>();
        (name, retained)
    });
    let expected = cases.map(|(name, _, routes)| {
        (
            name,
            routes.iter().map(|route| (*route).to_owned()).collect(),
        )
    });
    assert_eq!(actual, expected);
}

fn write_fixture(
    stage: &mut StageWriter,
    public_files: &[(&str, &[u8])],
    base: Option<(&str, &str)>,
) -> String {
    let mut views = vec![
        ("spare", None, "<p>Spare</p>"),
        ("topic/child", None, "<p>Child</p>"),
        ("topic", None, "<p>Topic</p>"),
        ("unread", None, "<p>Unread</p>"),
    ];
    // Mark three pages as framed so the writer inspects them and holds their bytes.
    let mut framed = vec!["spare", "topic/child", "topic"];
    if let Some((path, html)) = base {
        views.push((path, None, html));
        framed.push(path);
    }
    let before = generation_with_public_files(
        &views,
        ReviewSide::Before,
        Some(b"p {}"),
        Default::default(),
        public_files,
    );
    let after =
        generation_with_public_files(&views, ReviewSide::After, None, Default::default(), &[]);
    let mut comparison = comparison(Arc::new(before), Arc::new(after));
    comparison.entries = classified(&views, &views, &framed, &[]);
    let mut pending = stage.comparison().unwrap();
    write_before(
        comparison.before.as_ref(),
        comparison.after.as_ref(),
        &DocumentFacts::new(&comparison),
        &mut Default::default(),
        &Default::default(),
        &mut pending,
    )
    .unwrap();
    pending.finish().unwrap()
}

fn before_documents<'a>(writes: &'a Writes, root: &str) -> Vec<(&'a str, &'a [u8])> {
    let prefix = format!("{root}{}", generated_snapshot_path(""));
    writes
        .sorted()
        .into_iter()
        .filter_map(|(path, bytes)| {
            let route = path.strip_prefix(&prefix)?;
            route.ends_with("/index.html").then_some((route, bytes))
        })
        .collect()
}

fn assert_spill(writes: &Writes, reads: usize) {
    assert_eq!(writes.reads.len(), reads, "restored scratch files");
    assert_eq!(writes.removed, [".before-documents"]);
    assert_eq!(writes.directories, BTreeSet::from([String::new()]));
    assert!(
        writes
            .files
            .iter()
            .all(|file| !file.path.starts_with(".before-documents/"))
    );
}
