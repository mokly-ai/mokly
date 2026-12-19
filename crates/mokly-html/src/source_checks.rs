//! Source checks consume original tokens before HTML tree repair discards evidence.

use std::cell::RefCell;

use mokly_catalogue::html_driver::TokenObserver;
use mokly_catalogue::html_input::{DeliveredHtml, HtmlInput, HtmlShape};
use mokly_catalogue::html_tokens::{self, Error, StartTag, Token, reserved_navigation_attribute};
use mokly_catalogue::template_render::RenderedBody;
use mokly_catalogue::template_types::{TagName, forbidden_element};
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic_code::Code;
use crate::error::Result;
use crate::parse_result::ParseIssue;

#[cfg(test)]
#[path = "_tests_/template_deferred_tests.rs"]
mod template_deferred_tests;
#[cfg(test)]
#[path = "_tests_/template_markup_tests.rs"]
mod template_markup_tests;

enum Violation {
    ReservedNavigation,
    DuplicateNavigation(String),
    DuplicateAttribute(String),
    ForbiddenElement(String),
    ComputedElementName,
}

#[derive(Clone, Copy)]
enum Input<'a> {
    Raw { consumer: bool },
    Body(&'a RenderedBody, HtmlShape),
    SavedSlot(&'a RenderedBody),
}

impl Input<'_> {
    fn element_violation(self, tag: &StartTag) -> Option<(Violation, usize)> {
        let (body, shape) = match self {
            Self::Raw { .. } => return None,
            Self::Body(body, shape) => (body, shape),
            Self::SavedSlot(body) => (body, HtmlShape::Fragment),
        };
        let name = String::from_utf8_lossy(&tag.name);
        let start = tag.span.start + 1;
        let end = start + tag.name.len();
        let violation = if forbidden_element(&tag.name, shape) {
            if matches!(self, Self::SavedSlot(_)) && body.is_literal(start..end) {
                return None;
            }
            Violation::ForbiddenElement(name.into_owned())
        } else if TagName::new(&name, false).is_custom_element()
            && !body.is_literal_tag(&name, tag.span.start..end)
        {
            Violation::ComputedElementName
        } else {
            return None;
        };
        let index = body.spans.partition_point(|span| span.output.end <= start);
        let expression = body.spans[index..]
            .iter()
            .take_while(|span| span.output.start < end)
            .find(|span| !span.is_raw());
        Some((
            violation,
            expression.map_or(tag.span.start, |span| span.output.start),
        ))
    }
}

#[derive(Default)]
struct Evidence {
    page_tags: [bool; 3],
    repeated_page_tag: Option<usize>,
    violation: Option<(Violation, usize)>,
}

/// Bounded evidence from the original parse, checked after callback warnings are retained.
pub(crate) struct SourceChecks<'a> {
    source: &'a str,
    input: Input<'a>,
    evidence: RefCell<Evidence>,
}

impl<'a> SourceChecks<'a> {
    pub(crate) fn new(source: &'a str, consumer: bool) -> Self {
        Self::with_input(source, Input::Raw { consumer })
    }

    pub(crate) fn rendered(body: &'a RenderedBody, shape: HtmlShape, saved_slot: bool) -> Self {
        let input = if saved_slot {
            Input::SavedSlot(body)
        } else {
            Input::Body(body, shape)
        };
        Self::with_input(&body.text, input)
    }

    fn with_input(source: &'a str, input: Input<'a>) -> Self {
        Self {
            source,
            input,
            evidence: RefCell::default(),
        }
    }

    fn record(&self, token: &Token, reserved_navigation: bool) {
        let mut evidence = self.evidence.borrow_mut();
        if let Token::StartTag(tag) = token
            && let Some(index) = [b"html".as_slice(), b"head", b"body"]
                .iter()
                .position(|name| tag.name == *name)
        {
            if evidence.page_tags[index] {
                evidence.repeated_page_tag.get_or_insert(tag.span.start);
            }
            evidence.page_tags[index] = true;
        }
        if evidence.violation.is_some() {
            return;
        }
        evidence.violation = match token {
            Token::StartTag(tag)
                if reserved_navigation && !matches!(self.input, Input::SavedSlot(_)) =>
            {
                let offset = tag
                    .attributes
                    .iter()
                    .filter(|(name, _)| reserved_navigation_attribute(name))
                    .map(|(_, value)| value.span.start)
                    .min()
                    .unwrap_or(tag.span.start);
                Some((Violation::ReservedNavigation, offset))
            }
            Token::StartTag(tag) => self.input.element_violation(tag),
            Token::Error(error) if error.value == Error::DuplicateAttribute => {
                let name = self
                    .source
                    .get(error.span.start..error.span.end)
                    .unwrap_or("")
                    .to_ascii_lowercase();
                if matches!(
                    name.as_str(),
                    "href" | "data-nav-href" | "data-mokly-link" | "data-mokly-target"
                ) || name.starts_with("data-mokly-link-control")
                {
                    Some((Violation::DuplicateNavigation(name), error.span.start))
                } else if !matches!(self.input, Input::Raw { consumer: false }) {
                    Some((Violation::DuplicateAttribute(name), error.span.start))
                } else {
                    None
                }
            }
            _ => None,
        };
    }

    fn page_violation(&self) -> Option<usize> {
        const DOCTYPE: &[u8] = b"<!doctype html>";
        let source = self.source.trim_start();
        if !source
            .as_bytes()
            .get(..DOCTYPE.len())
            .is_some_and(|text| text.eq_ignore_ascii_case(DOCTYPE))
        {
            return Some(self.source.len() - source.len());
        }
        let evidence = self.evidence.borrow();
        evidence.repeated_page_tag.or_else(|| {
            (evidence.page_tags != [true; 3]).then_some(self.source.len() - source.len())
        })
    }

    fn page(&self) -> Result<()> {
        self.page_violation()
            .map_or(Ok(()), |_| Err(invalid_page().into()))
    }

    /// Page structure keeps precedence over the first token-level source failure.
    pub(crate) fn validate(self, page: bool) -> Result<()> {
        if page {
            self.page()?;
        }
        self.issue().map_or(Ok(()), |(issue, _)| Err(issue.into()))
    }

    /// Check one render with the original location of its tokens.
    pub(crate) fn validate_rendered(
        self,
        locate: impl FnOnce(usize) -> SourceLocation,
    ) -> std::result::Result<(), ParseIssue> {
        if matches!(self.input, Input::Body(_, HtmlShape::Document))
            && let Some(offset) = self.page_violation()
        {
            return Err(invalid_page().at(locate(offset)));
        }
        self.issue()
            .map_or(Ok(()), |(issue, offset)| Err(issue.at(locate(offset))))
    }

    fn issue(self) -> Option<(ParseIssue, usize)> {
        let (violation, offset) = self.evidence.into_inner().violation?;
        let issue = match violation {
            Violation::ReservedNavigation => ParseIssue::new(
                Code::BuildInvalid,
                fixed!("reserved navigation metadata in consumer output"),
            ),
            Violation::DuplicateNavigation(name) => ParseIssue::new(
                Code::BuildInvalid,
                MessageText::from(fixed!("duplicate navigation attribute ")).input(name),
            ),
            Violation::DuplicateAttribute(name) => {
                let mut message = MessageText::from(fixed!("duplicate attribute ")).input(name);
                if matches!(self.input, Input::Raw { consumer: true }) {
                    message.push_fixed(fixed!(" in consumer output"));
                }
                ParseIssue::new(Code::BuildInvalid, message)
            }
            Violation::ForbiddenElement(name) => ParseIssue::new(
                Code::HtmlElement,
                MessageText::from(fixed!("forbidden element ")).input(name),
            ),
            Violation::ComputedElementName => {
                ParseIssue::new(Code::HtmlElement, TagName::COMPUTED_ELEMENT)
            }
        };
        Some((issue, offset))
    }
}

fn invalid_page() -> ParseIssue {
    ParseIssue::new(
        Code::HtmlElement,
        fixed!("page must start with <!doctype html> and contain one html, head and body element"),
    )
}

impl TokenObserver for SourceChecks<'_> {
    fn observe(&self, token: &Token) {
        let reserved_navigation = matches!(
            token,
            Token::StartTag(tag) if tag.attributes.keys().any(|name| reserved_navigation_attribute(name))
        );
        self.record(token, reserved_navigation);
    }
}

fn scan(input: HtmlInput<'_>, fragment_markers: bool) -> SourceChecks<'_> {
    let checks = SourceChecks::new(input.text(), fragment_markers);
    for parsed in html_tokens::parse(input) {
        checks.record(&parsed.token, parsed.reserved_navigation);
    }
    checks
}

/// Reject reserved authored metadata before HTML5 parsing removes duplicates.
pub fn validate<'a>(input: impl Into<HtmlInput<'a>>, fragment_markers: bool) -> Result<()> {
    scan(input.into(), fragment_markers).validate(false)
}

/// Validate callback page structure before the parser can imply missing wrappers.
pub fn page(html: DeliveredHtml<'_>) -> Result<()> {
    scan(html.into(), false).page()
}
