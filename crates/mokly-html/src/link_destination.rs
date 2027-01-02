//! Resolve a logical destination: its catalogue path, and its effective
//! viewport, scheme, and first flow step.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::paths::is_entry_path;
use mokly_model::routes;

use crate::diagnostic_code::Code;
use crate::error::{Result, invalid};

pub(crate) fn route(
    entry: &ModelEntry,
    entries: &BTreeMap<String, &ModelEntry>,
    viewport: Viewport,
    scheme: ColorScheme,
) -> Result<String> {
    let mut entry = entry;
    let mut visited = BTreeSet::new();
    loop {
        let path = &entry.metadata.path;
        if !visited.insert(path) {
            return Err(invalid(Code::BuildInvalid, fixed!("cyclic use case link")));
        }
        return Ok(match &entry.content {
            EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => {
                routes::view(
                    path,
                    viewport,
                    if visual.color_schemes.contains(&scheme) {
                        scheme
                    } else {
                        ColorScheme::Light
                    },
                )
            }
            EntryContent::Page => routes::document(path, ColorScheme::Light),
            EntryContent::Document { color_schemes, .. } => routes::document(
                path,
                if color_schemes.contains(&scheme) {
                    scheme
                } else {
                    ColorScheme::Light
                },
            ),
            EntryContent::UseCase { steps } => {
                let screen = steps
                    .first()
                    .and_then(|step| entries.get(&step.screen_path.to_ascii_lowercase()))
                    .ok_or_else(|| {
                        invalid(
                            Code::BuildInvalid,
                            fixed!("use case link has no first screen"),
                        )
                    })?;
                entry = screen;
                continue;
            }
        });
    }
}

/// The complete catalogue path of the entry that a logical destination
/// names. A relative destination resolves from the folder of the source
/// entry, or of the entry that a variant source varies. A destination that
/// names the earlier path of a moved entry fails with its new path.
pub(crate) fn resolve_path(
    path: &str,
    source: &ModelEntry,
    entries: &BTreeMap<String, &ModelEntry>,
) -> Result<String> {
    let parent = source
        .metadata
        .variant_of
        .as_ref()
        .and_then(|parent| entries.get(&parent.to_ascii_lowercase()))
        .copied()
        .unwrap_or(source);
    let base = if parent.metadata.is_index {
        parent.metadata.path.as_str()
    } else {
        parent
            .metadata
            .path
            .rsplit_once('/')
            .map_or("", |(folder, _)| folder)
    };
    let path = if path.starts_with("./") || path.starts_with("../") {
        routes::resolve(format!("{base}/index.html").trim_start_matches('/'), path)
    } else {
        Some(path.into())
    };
    let path = path.filter(|path| is_entry_path(path)).ok_or_else(|| {
        invalid(
            Code::BuildInvalid,
            fixed!("logical destination is not a valid catalogue path"),
        )
    })?;
    if let Some(target) = entries.get(&path.to_ascii_lowercase()) {
        return Ok(target.metadata.path.clone());
    }
    if let Some(target) = entries.values().find(|entry| {
        entry
            .metadata
            .moved_from
            .as_deref()
            .is_some_and(|previous| previous.eq_ignore_ascii_case(&path))
    }) {
        return Err(invalid(
            Code::MovedLinkTarget,
            missing_target(&path)
                .fixed(fixed!("; it moved to "))
                .input(&target.metadata.path),
        ));
    }
    Err(invalid(Code::UnknownLinkTarget, missing_target(&path)))
}

/// The words of a catalogue link whose target does not exist, with the path
/// as input.
pub(crate) fn missing_target(path: &str) -> MessageText {
    let message = MessageText::from(fixed!("link target "))
        .input(path)
        .fixed(fixed!(" does not exist"));
    if !is_earlier_compile_link(path) {
        return message;
    }
    message.fixed(fixed!(
        "; the code can belong to an earlier compile, so remove its event listener when the module runs again"
    ))
}

/// Whether the sidecar named this path for a `mockLink()` result of a compile
/// that the running render does not belong to.
fn is_earlier_compile_link(path: &str) -> bool {
    path.strip_prefix("mokly-earlier-compile-")
        .is_some_and(|token| token.len() == 48 && token.bytes().all(|b| b.is_ascii_hexdigit()))
}
