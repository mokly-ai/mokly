//! Turn each html5gum event into one Mokly token and the matching html5ever tokens.

use std::collections::BTreeMap;
use std::convert::Infallible;
use std::mem;

use html5ever::tendril::StrTendril;
use html5ever::tokenizer::states::RawKind;
use html5ever::tokenizer::{self, TagKind, TokenSink, TokenSinkResult};
use html5ever::tree_builder::TreeBuilder;
use html5ever::{Attribute, QualName};
use html5gum::State;
use html5gum::emitters::callback::{Callback, CallbackEvent};

use crate::html_driver::{DriverSink, TokenObserver};
use crate::html_source_map::{Recorder, SourceMap};
use crate::html_token_types::{Doctype, EndTag, Error, ErrorToken, Span, Spanned, StartTag, Token};

/// The start tag that html5gum is still reading.
#[derive(Default)]
struct OpenTag {
    name: Vec<u8>,
    start: usize,
    token_attributes: BTreeMap<Vec<u8>, Spanned>,
    tree_attributes: Vec<Attribute>,
    current: Option<Vec<u8>>,
    duplicates: bool,
}

/// Sends each event to the sink hooks and to the tree builder, in source order.
pub(crate) struct EventSink<'a, Sink: DriverSink> {
    /// The tree builder that consumes each forwarded token.
    pub(crate) builder: &'a TreeBuilder<Sink::Handle, Sink>,
    offset: usize,
    tag: OpenTag,
    /// Tokenizer state selected by the tree builder.
    pub(crate) next_state: Option<State>,
    /// Source origins collected before events combine emitted chunks.
    pub(crate) recorder: Recorder<'a>,
    observer: Option<&'a dyn TokenObserver>,
}

impl<'a, Sink: DriverSink> EventSink<'a, Sink> {
    /// Bind token events and their source origins to one tree builder.
    pub(crate) fn new(
        builder: &'a TreeBuilder<Sink::Handle, Sink>,
        source: &'a str,
        offset: usize,
        observer: Option<&'a dyn TokenObserver>,
    ) -> Self {
        Self {
            builder,
            offset,
            tag: OpenTag::default(),
            next_state: None,
            recorder: Recorder::new(source, offset),
            observer,
        }
    }
}

impl<Sink: DriverSink> EventSink<'_, Sink> {
    fn span(&self, span: html5gum::Span<usize>) -> Span {
        Span {
            start: span.start + self.offset,
            end: span.end + self.offset,
        }
    }

    fn send(&mut self, token: &Token, tree_tokens: Vec<tokenizer::Token>) {
        if let Some(observer) = self.observer {
            observer.observe(token);
        }
        self.builder.sink.before_token(token);
        for tree_token in tree_tokens {
            let result = self.builder.process_token(tree_token, 1);
            self.next_state = requested_state(result);
        }
        self.builder.sink.after_token();
    }

    fn attribute_name(&mut self, name: &[u8], span: Span) {
        if self.tag.token_attributes.contains_key(name) {
            self.tag.current = None;
            self.tag.duplicates = true;
            let error = Token::Error(ErrorToken {
                value: Error::DuplicateAttribute,
                span,
            });
            self.send(&error, Vec::new());
            return;
        }
        let value = Spanned {
            value: Vec::new(),
            span,
            source_map: SourceMap::plain(Span {
                start: span.end,
                end: span.end,
            }),
        };
        self.tag.token_attributes.insert(name.to_vec(), value);
        self.tag.tree_attributes.push(Attribute {
            name: QualName::new(None, Default::default(), text(name).into()),
            value: StrTendril::new(),
        });
        self.tag.current = Some(name.to_vec());
    }

    fn attribute_value(&mut self, value: &[u8], span: Span) {
        let source_map = self.recorder.attribute(value);
        let Some(name) = &self.tag.current else {
            return;
        };
        if let Some(attribute) = self.tag.token_attributes.get_mut(name) {
            attribute.value.extend_from_slice(value);
            attribute.span.end = span.end + 1;
            attribute.source_map = source_map;
        }
        if let Some(attribute) = self.tag.tree_attributes.last_mut() {
            attribute.value.push_slice(&text(value));
            if self.tag.name == b"template"
                && !self
                    .builder
                    .adjusted_current_node_present_but_not_in_html_namespace()
            {
                lowercase_shadow_root_mode(attribute);
            }
        }
    }

    fn close_start_tag(&mut self, self_closing: bool, end: usize) {
        let tag = mem::take(&mut self.tag);
        let token = Token::StartTag(StartTag {
            name: tag.name.clone(),
            attributes: tag.token_attributes,
            self_closing,
            span: Span {
                start: tag.start,
                end,
            },
        });
        let tree_token = tokenizer::TagToken(tokenizer::Tag {
            kind: TagKind::StartTag,
            name: text(&tag.name).into(),
            self_closing,
            attrs: tag.tree_attributes,
            had_duplicate_attributes: tag.duplicates,
        });
        self.send(&token, vec![tree_token]);
    }

    fn end_tag(&mut self, name: &[u8], span: Span) {
        self.tag = OpenTag::default();
        let token = Token::EndTag(EndTag {
            name: name.to_vec(),
            span,
        });
        let tree_token = tokenizer::TagToken(tokenizer::Tag {
            kind: TagKind::EndTag,
            name: text(name).into(),
            self_closing: false,
            attrs: Vec::new(),
            had_duplicate_attributes: false,
        });
        self.send(&token, vec![tree_token]);
    }

    fn string(&mut self, value: &[u8], span: Span) {
        let mut tree_tokens = Vec::new();
        for (index, part) in text(value).split('\0').enumerate() {
            if index > 0 {
                tree_tokens.push(tokenizer::NullCharacterToken);
            }
            if !part.is_empty() {
                tree_tokens.push(tokenizer::CharacterTokens(part.into()));
            }
        }
        let token = Token::String(Spanned {
            value: value.to_vec(),
            span,
            source_map: self.recorder.text(value),
        });
        self.send(&token, tree_tokens);
    }
}

impl<Sink: DriverSink> Callback<Infallible, usize> for EventSink<'_, Sink> {
    fn handle_event(
        &mut self,
        event: CallbackEvent<'_>,
        span: html5gum::Span<usize>,
    ) -> Option<Infallible> {
        let span = self.span(span);
        match event {
            CallbackEvent::OpenStartTag { name } => {
                self.tag.name = name.to_vec();
                self.tag.start = span.start;
            }
            CallbackEvent::AttributeName { name } => self.attribute_name(name, span),
            CallbackEvent::AttributeValue { value } => self.attribute_value(value, span),
            CallbackEvent::CloseStartTag { self_closing } => {
                self.close_start_tag(self_closing, span.end);
            }
            CallbackEvent::EndTag { name } => self.end_tag(name, span),
            CallbackEvent::String { value } => self.string(value, span),
            CallbackEvent::Comment { value } => {
                let token = Token::Comment(Spanned {
                    value: value.to_vec(),
                    span,
                    source_map: SourceMap::plain(span),
                });
                self.send(&token, vec![tokenizer::CommentToken(text(value).into())]);
            }
            CallbackEvent::Doctype {
                name,
                public_identifier,
                system_identifier,
                force_quirks,
            } => {
                let token = Token::Doctype(Doctype {
                    name: Some(name.to_vec()),
                    public_identifier: public_identifier.map(<[u8]>::to_vec),
                    system_identifier: system_identifier.map(<[u8]>::to_vec),
                    force_quirks,
                    span,
                });
                let tree_token = tokenizer::DoctypeToken(tokenizer::Doctype {
                    name: Some(text(name).into()),
                    public_id: public_identifier.map(|value| text(value).into()),
                    system_id: system_identifier.map(|value| text(value).into()),
                    force_quirks,
                });
                self.send(&token, vec![tree_token]);
            }
            CallbackEvent::Error(error) => {
                let token = Token::Error(ErrorToken {
                    value: Error::Other(format!("{error:?}")),
                    span,
                });
                self.send(&token, vec![tokenizer::ParseError(error.as_str().into())]);
            }
        }
        None
    }
}

fn requested_state<Handle>(result: TokenSinkResult<Handle>) -> Option<State> {
    match result {
        TokenSinkResult::Continue | TokenSinkResult::EncodingIndicator(_) => None,
        TokenSinkResult::Script(_) => Some(State::Data),
        TokenSinkResult::Plaintext => Some(State::PlainText),
        TokenSinkResult::RawData(RawKind::Rcdata) => Some(State::RcData),
        TokenSinkResult::RawData(RawKind::Rawtext) => Some(State::RawText),
        TokenSinkResult::RawData(RawKind::ScriptData)
        | TokenSinkResult::RawData(RawKind::ScriptDataEscaped(_)) => Some(State::ScriptData),
    }
}

/// html5ever matches the shadow root modes with case, and the HTML standard ignores it.
/// The host is the current node, so only a template directly in an HTML element needs this.
fn lowercase_shadow_root_mode(attribute: &mut Attribute) {
    if attribute.name.local.as_ref() == "shadowrootmode"
        && let Some(mode) = ["open", "closed"]
            .into_iter()
            .find(|mode| attribute.value.eq_ignore_ascii_case(mode))
    {
        attribute.value = mode.into();
    }
}

fn text(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}
