//! The DevTools steps of one picture, and the clip of each layout.

use mokly_model::axes::Viewport;
use serde::de::{DeserializeOwned, IgnoredAny};

use super::capture::{Layout, Picture, PictureRequest};
use super::cdp::{Cdp, CdpError};
use super::commands::{
    Attached, Clip, Command, ContentBox, Evaluated, LayoutMetrics, MediaFeature, Navigated,
    Screenshot, TargetCreated,
};

/// The longest side of a picture, in pixels.
const LIMIT: u32 = 4000;
/// The frame of a desktop view: width and height in CSS pixels.
const DESKTOP: (u32, u32) = (1280, 800);
/// The frame of a mobile view.
const MOBILE: (u32, u32) = (390, 844);

/// Wait for the fonts of the document.
const FONTS_READY: &str = "document.fonts.ready.then(() => true)";

/// The content box of the frame probe: the smallest rectangle that holds each
/// client rectangle with an area of the children of the body, in document
/// coordinates. An element without rectangles adds its own children. It walks
/// the nodes itself, because the filter of a tree walker cannot run while the
/// scripts of the page are off.
const CONTENT_BOX: &str = r#"(() => {
  let box = null;
  const add = (rects) => {
    for (const rect of rects)
      if (rect.width > 0 && rect.height > 0)
        box = box
          ? [Math.min(box[0], rect.left), Math.min(box[1], rect.top), Math.max(box[2], rect.right), Math.max(box[3], rect.bottom)]
          : [rect.left, rect.top, rect.right, rect.bottom];
  };
  const visit = (parent) => {
    for (const node of parent.childNodes) {
      let rects;
      if (node.nodeType === 1) rects = node.getClientRects();
      else if (node.nodeType === 3) {
        const range = document.createRange();
        range.selectNodeContents(node);
        rects = range.getClientRects();
      } else continue;
      if (rects.length) add(rects);
      else if (node.nodeType === 1) visit(node);
    }
  };
  if (document.body) visit(document.body);
  return box && { x: box[0] + scrollX, y: box[1] + scrollY, width: box[2] - box[0], height: box[3] - box[1] };
})()"#;

/// Load the document of `request` in a new page and take its picture.
pub(super) async fn take(cdp: &mut Cdp, request: &PictureRequest) -> Result<Picture, CdpError> {
    let (width, height) = match request.layout {
        Layout::ContentBox => DESKTOP,
        Layout::Frame { .. } => frame(request.viewport),
    };
    let target: TargetCreated = cdp
        .call(None, &Command::CreateTarget { url: "about:blank" })
        .await?;
    let attached: Attached = cdp
        .call(
            None,
            &Command::AttachToTarget {
                target_id: &target.target_id,
                flatten: true,
            },
        )
        .await?;
    let session = Some(attached.session_id.as_str());
    for command in [
        Command::EnablePage {},
        Command::DisableScripts { value: true },
        Command::DeviceMetrics {
            width,
            height,
            device_scale_factor: 1,
            mobile: false,
        },
        Command::EmulatedMedia {
            features: [MediaFeature {
                name: "prefers-color-scheme",
                value: request.scheme,
            }],
        },
    ] {
        cdp.call::<IgnoredAny>(session, &command).await?;
    }
    cdp.forget_events();
    let url = request.url.as_str();
    let navigated: Navigated = cdp.call(session, &Command::Navigate { url }).await?;
    if let Some(error_text) = navigated.error_text.filter(|text| !text.is_empty()) {
        return Err(CdpError::Load { error_text });
    }
    cdp.event(&attached.session_id, "Page.loadEventFired")
        .await?;
    evaluate::<bool>(cdp, session, FONTS_READY, true).await?;
    let (clip, cut) = match request.layout {
        Layout::ContentBox => {
            let content = evaluate::<ContentBox>(cdp, session, CONTENT_BOX, false).await?;
            content_clip(content)
        }
        Layout::Frame { full_page: false } => (clip(0, 0, width, height), false),
        Layout::Frame { full_page: true } => {
            let metrics: LayoutMetrics = cdp.call(session, &Command::LayoutMetrics {}).await?;
            full_page_clip(width, height, metrics.css_content_size.height)
        }
    };
    let beyond = clip.x < 0
        || clip.y < 0
        || clip.x + i64::from(clip.width) > i64::from(width)
        || clip.y + i64::from(clip.height) > i64::from(height);
    let shot: Screenshot = cdp
        .call(
            session,
            &Command::Screenshot {
                format: "png",
                clip,
                capture_beyond_viewport: beyond,
            },
        )
        .await?;
    Ok(Picture {
        png: shot.data,
        width: clip.width,
        height: clip.height,
        cut,
    })
}

/// Run a script in the page and give its JSON value. A thrown error fails.
async fn evaluate<T: DeserializeOwned>(
    cdp: &mut Cdp,
    session: Option<&str>,
    expression: &str,
    await_promise: bool,
) -> Result<Option<T>, CdpError> {
    let evaluated: Evaluated<T> = cdp
        .call(
            session,
            &Command::Evaluate {
                expression,
                await_promise,
                return_by_value: true,
            },
        )
        .await?;
    if let Some(details) = evaluated.exception_details {
        let message = details
            .exception
            .and_then(|exception| exception.description)
            .unwrap_or(details.text);
        return Err(CdpError::Failed { message });
    }
    Ok(evaluated.result.value)
}

/// The frame of a viewport.
fn frame(viewport: Viewport) -> (u32, u32) {
    match viewport {
        Viewport::Mobile => MOBILE,
        Viewport::Desktop => DESKTOP,
    }
}

fn clip(x: i64, y: i64, width: u32, height: u32) -> Clip {
    Clip {
        x,
        y,
        width,
        height,
        scale: 1,
    }
}

/// The content box rounded outward to whole pixels, each side from 1 to
/// 4,000. No content box gives the desktop frame.
fn content_clip(content: Option<ContentBox>) -> (Clip, bool) {
    let Some(content) = content else {
        return (clip(0, 0, DESKTOP.0, DESKTOP.1), false);
    };
    let left = content.x.floor();
    let top = content.y.floor();
    let (width, cut_width) = side((content.x + content.width).ceil() - left);
    let (height, cut_height) = side((content.y + content.height).ceil() - top);
    (
        clip(left as i64, top as i64, width, height),
        cut_width || cut_height,
    )
}

/// The content height from the frame height to 4,000 pixels.
fn full_page_clip(width: u32, frame_height: u32, content: f64) -> (Clip, bool) {
    let (height, cut) = side(content.ceil().max(f64::from(frame_height)));
    (clip(0, 0, width, height), cut)
}

/// One side of a picture from 1 to 4,000 pixels, and whether it was cut.
fn side(length: f64) -> (u32, bool) {
    let limit = f64::from(LIMIT);
    if length > limit {
        (LIMIT, true)
    } else {
        (length.max(1.0) as u32, false)
    }
}

#[cfg(test)]
#[path = "_tests_/picture_tests.rs"]
mod picture_tests;
