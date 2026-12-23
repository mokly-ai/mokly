//! The DevTools steps that find a described element in one document and
//! describe it.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::capture::PictureRequest;
use super::cdp::{Cdp, CdpError};
use super::element_script::{DESCRIBE_ELEMENT, STYLES};
use super::picture;

/// One description to find: the document, laid out as for its picture, and
/// the regions of the usage of its view.
#[derive(Clone, Debug, PartialEq)]
pub struct DescribeRequest {
    /// The document, its frame and its colour scheme.
    pub page: PictureRequest,
    /// The `ElementRef` of the call, as the agent gave it.
    pub element: Value,
    /// Each region of the view's usage, by its index.
    pub regions: Vec<Region>,
    /// Whether region 0 is the root region of a component's own page.
    pub root: bool,
}

/// One region of a view's usage.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Region {
    /// `instance`, `slot` or `root`.
    pub kind: &'static str,
    /// The instance key or the slot key; none for the root.
    pub key: Option<String>,
}

/// The element that matched, as the page shows it.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Described {
    /// `exact` or `guess`.
    #[serde(rename = "match")]
    pub matched: String,
    /// The local name.
    pub tag: String,
    /// The `id` attribute.
    pub id: Option<String>,
    /// The `class` attribute.
    pub class_name: Option<String>,
    /// The text content, with each run of white space as one space.
    pub text: DescribedPart,
    /// The outer HTML.
    pub html: DescribedPart,
    /// The border box in CSS pixels from the top left of the document.
    #[serde(rename = "box")]
    pub border_box: DescribedBox,
    /// The computed value of each style of the list.
    pub styles: BTreeMap<String, String>,
    /// The index of the element's region, or none outside every region.
    pub region: Option<usize>,
}

/// The first characters of a text, and the count of all its characters.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct DescribedPart {
    /// The first characters.
    pub value: String,
    /// The count of all characters.
    pub length: usize,
}

/// A box in CSS pixels.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
pub struct DescribedBox {
    /// The left edge.
    pub x: f64,
    /// The top edge.
    pub y: f64,
    /// The width.
    pub width: f64,
    /// The height.
    pub height: f64,
}

/// Load the document of `request` as for its picture, and run the script
/// that finds and describes the element.
pub(super) async fn describe(
    cdp: &mut Cdp,
    request: &DescribeRequest,
) -> Result<Option<Described>, CdpError> {
    let page = picture::frame_size(request.page.frame);
    let session = picture::load(cdp, &request.page, page).await?;
    let input = json!({
        "ref": request.element,
        "regions": request.regions,
        "root": request.root,
        "styles": STYLES,
    });
    let expression = format!("({DESCRIBE_ELEMENT})({input})");
    picture::evaluate::<Described>(cdp, Some(&session), &expression, false).await
}
