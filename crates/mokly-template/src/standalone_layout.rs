//! The standalone engine has no catalogue tree builder or component registry.

use html5gum::emitters::callback::{CallbackEmitter, CallbackEvent};
use html5gum::{Span, State, Tokenizer};

use crate::html_layout::{HtmlLayout, TextElement, TextMode};

pub(crate) fn scan(text: &str) -> HtmlLayout {
    let mut layout = HtmlLayout::default();
    let mut opening = 0;
    let mut name = Vec::new();
    let mut active = None;
    let emitter = CallbackEmitter::new(|event: CallbackEvent<'_>, span: Span| {
        match event {
            CallbackEvent::OpenStartTag { name: tag } => {
                name.clear();
                name.extend_from_slice(tag);
                opening = span.start;
            }
            CallbackEvent::CloseStartTag { .. } => {
                layout.start_tags.push(opening..span.end);
                if let Some(mode) = TextMode::for_html_element(&name) {
                    active = Some(TextElement {
                        opening: opening..span.end,
                        text_end: text.len(),
                        mode,
                    });
                    return Some(match mode {
                        TextMode::Rcdata => State::RcData,
                        TextMode::Plaintext => State::PlainText,
                        TextMode::Raw if name == b"script" => State::ScriptData,
                        TextMode::Raw => State::RawText,
                    });
                }
            }
            CallbackEvent::EndTag { .. } => {
                layout.end_tags.push(span.start..span.end);
                if let Some(mut element) = active.take() {
                    element.text_end = span.start;
                    layout.text_elements.push(element);
                }
            }
            CallbackEvent::Comment { .. } => layout.comments.push(span.start..span.end),
            _ => {}
        }
        None
    });
    let mut tokens = Tokenizer::new_with_emitter(text, emitter);
    while let Some(result) = tokens.next() {
        match result {
            Ok(state) => tokens.set_state(state),
            Err(error) => match error {},
        }
    }
    if let Some(element) = active {
        layout.text_elements.push(element);
    }
    layout
}
