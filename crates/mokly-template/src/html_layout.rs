//! Source regions selected by an HTML tokenizer and its tree builder.

use std::ops::Range;

/// The token boundaries that template lowering and finalization use.
#[derive(Default)]
pub struct HtmlLayout {
    /// The complete source ranges of start tags.
    pub start_tags: Vec<Range<usize>>,
    /// The complete source ranges of end tags.
    pub end_tags: Vec<Range<usize>>,
    /// Regions the HTML parser reads in a text mode other than data.
    pub text_elements: Vec<TextElement>,
    /// The complete source ranges of HTML comments.
    pub comments: Vec<Range<usize>>,
}

/// A tokenizer text mode selected when processing an HTML element.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TextMode {
    /// The parser reads character references and an end tag.
    Rcdata,
    /// The parser keeps character references as text.
    Raw,
    /// The parser reads all remaining input as text.
    Plaintext,
}

impl TextMode {
    /// The text mode of an admitted HTML element with scripting disabled.
    pub fn for_html_element(name: &[u8]) -> Option<Self> {
        const ELEMENTS: &[(&[u8], TextMode)] = &[
            (b"title", TextMode::Rcdata),
            (b"textarea", TextMode::Rcdata),
            (b"style", TextMode::Raw),
            (b"script", TextMode::Raw),
            (b"xmp", TextMode::Raw),
            (b"iframe", TextMode::Raw),
            (b"noembed", TextMode::Raw),
            (b"noframes", TextMode::Raw),
            (b"plaintext", TextMode::Plaintext),
        ];
        ELEMENTS
            .iter()
            .find_map(|(tag, mode)| name.eq_ignore_ascii_case(tag).then_some(*mode))
    }
}

/// The start tag, text, and optional matching end tag of a text element.
pub struct TextElement {
    /// The source range of the opening tag.
    pub opening: Range<usize>,
    /// The start of the matching end tag, or end of input.
    pub text_end: usize,
    /// The mode in which HTML reads the text.
    pub mode: TextMode,
}

/// Select the HTML scanner and the component names that composition can resolve.
#[derive(Clone, Copy)]
pub struct CompileHtml<'a> {
    /// The HTML scanner for the document or fragment.
    pub layout: fn(&str) -> HtmlLayout,
    /// The component registry lookup.
    pub registered: &'a dyn Fn(&str) -> bool,
}
