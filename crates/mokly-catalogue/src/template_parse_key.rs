//! Content identity for parsing one rendered HTML body and its source positions.

use mokly_model::catalogue::SourceLocation;
use sha2::{Digest, Sha256};

use crate::template_render::RenderedBody;

pub(crate) struct ParseKey(Sha256);

pub(crate) enum ParseMode {
    Fragment,
    Document,
    SavedSlot,
}

impl ParseKey {
    pub(crate) fn new(mode: ParseMode, name: &str, body: &RenderedBody) -> Self {
        let mut key = Self(Sha256::new());
        key.0.update([mode as u8]);
        key.text(name);
        key.text(&body.text);
        key.number(body.spans.len());
        for span in &body.spans {
            for boundary in [
                span.output.start,
                span.output.end,
                span.source.start,
                span.source.end,
            ] {
                key.number(boundary);
            }
            key.0.update([span.kind as u8]);
        }
        key.number(
            body.captured_tag_names
                .as_ref()
                .map_or(0, |names| names.len()),
        );
        for name in body.captured_tag_names.as_deref().into_iter().flatten() {
            key.text(name);
        }
        let sites = body.handles.sites_with_paths();
        key.number(sites.len());
        for (offset, token, path) in sites {
            key.number(offset);
            key.text(token);
            key.text(path);
        }
        key
    }

    pub(crate) fn text(&mut self, text: &str) {
        self.number(text.len());
        self.0.update(text.as_bytes());
    }

    pub(crate) fn number(&mut self, value: usize) {
        self.0.update(value.to_le_bytes());
    }

    pub(crate) fn flag(&mut self, value: bool) {
        self.0.update([u8::from(value)]);
    }

    pub(crate) fn location(&mut self, location: &SourceLocation) {
        self.text(&location.path);
        self.number(location.line);
        self.number(location.column);
        self.flag(location.export.is_some());
        if let Some(export) = &location.export {
            self.text(export);
        }
    }

    pub(crate) fn finish(self) -> [u8; 32] {
        self.0.finalize().into()
    }
}
