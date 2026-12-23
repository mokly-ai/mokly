//! The DevTools steps of one picture, and the clip of each layout.

use serde::de::{DeserializeOwned, IgnoredAny};

use super::capture::{Frame, Layout, Picture, PictureRequest};
use super::cdp::{Cdp, CdpError};
use super::commands::{
    Attached, Clip, Command, ContentBox, Evaluated, LayoutMetrics, MediaFeature, Navigated,
    Screenshot, TargetCreated,
};

/// The longest side of a picture, in pixels.
const LIMIT: u32 = 4000;
/// The desktop frame of the viewer: width and height in CSS pixels.
const DESKTOP: (u32, u32) = (1280, 800);
/// The mobile frame of the viewer.
const MOBILE: (u32, u32) = (390, 844);
/// The widest reading frame of the viewer.
const READING: (u32, u32) = (760, 800);

/// Wait for the fonts of the document, and give the HTTP status of its
/// response. A browser that does not give the status, such as a Chromium
/// before version 109, gives 0.
const FONTS_AND_STATUS: &str = r#"document.fonts.ready.then(
  () => performance.getEntriesByType("navigation")[0]?.responseStatus ?? 0
)"#;

/// Lay the document out at its new size, then wait for its fonts and for each
/// of its images. An image that fails to load or decode ends its wait too.
const FONTS_AND_IMAGES: &str = r#"(() => {
  document.documentElement?.getBoundingClientRect();
  return Promise.all([
    document.fonts.ready,
    ...[...document.images].map((image) => image.decode().catch(() => null)),
  ]).then(() => true);
})()"#;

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

/// Load the document of `request` in a new page and take its picture. The
/// picture leaves `serve_only` off, and the capture sets it from the sandbox
/// of its browser.
pub(super) async fn take(cdp: &mut Cdp, request: &PictureRequest) -> Result<Picture, CdpError> {
    let mut page = frame_size(request.frame);
    let session_id = load(cdp, request, page).await?;
    let session = Some(session_id.as_str());
    let (clip, cut) = match request.layout {
        Layout::Frame { full_page: false } => (clip(page), false),
        Layout::Frame { full_page: true } => {
            let metrics: LayoutMetrics = cdp.call(session, &Command::LayoutMetrics {}).await?;
            full_page_clip(page, metrics.css_content_size.height)
        }
        Layout::Component => {
            let content = evaluate::<ContentBox>(cdp, session, CONTENT_BOX, false).await?;
            match component_frame(content) {
                None => (clip(page), false),
                Some((frame, cut)) => {
                    lay_out(cdp, session, frame).await?;
                    evaluate::<bool>(cdp, session, FONTS_AND_IMAGES, true).await?;
                    page = frame;
                    (clip(frame), cut)
                }
            }
        }
    };
    let shot: Screenshot = cdp
        .call(
            session,
            &Command::Screenshot {
                format: "png",
                clip,
                capture_beyond_viewport: clip.width > page.0 || clip.height > page.1,
            },
        )
        .await?;
    Ok(Picture {
        png: shot.data,
        width: clip.width,
        height: clip.height,
        cut,
        serve_only: false,
    })
}

/// Open a page with scripts off at the size `page`, load the document of
/// `request` with its colour scheme, and wait for its load and its fonts.
/// Give the session of the page. A response with an HTTP status other than
/// 200 fails, because Chromium loads the error body of serve as a page. An
/// unknown status passes.
pub(super) async fn load(
    cdp: &mut Cdp,
    request: &PictureRequest,
    page: (u32, u32),
) -> Result<String, CdpError> {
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
    cdp.call::<IgnoredAny>(session, &Command::EnablePage {})
        .await?;
    cdp.call::<IgnoredAny>(session, &Command::DisableScripts { value: true })
        .await?;
    lay_out(cdp, session, page).await?;
    let scheme = Command::EmulatedMedia {
        features: [MediaFeature {
            name: "prefers-color-scheme",
            value: request.scheme,
        }],
    };
    cdp.call::<IgnoredAny>(session, &scheme).await?;
    cdp.forget_events();
    let url = request.url.as_str();
    let navigated: Navigated = cdp.call(session, &Command::Navigate { url }).await?;
    if let Some(error_text) = navigated.error_text.filter(|text| !text.is_empty()) {
        return Err(CdpError::Load { error_text });
    }
    cdp.event(&attached.session_id, "Page.loadEventFired")
        .await?;
    let status = evaluate::<u16>(cdp, session, FONTS_AND_STATUS, true).await?;
    if let Some(status) = status.filter(|status| !matches!(status, 0 | 200)) {
        return Err(CdpError::Status { status });
    }
    Ok(attached.session_id)
}

/// Set the size that the page lays out at, at a device scale factor of 1.
async fn lay_out(cdp: &mut Cdp, session: Option<&str>, size: (u32, u32)) -> Result<(), CdpError> {
    let metrics = Command::DeviceMetrics {
        width: size.0,
        height: size.1,
        device_scale_factor: 1,
        mobile: false,
    };
    cdp.call::<IgnoredAny>(session, &metrics).await?;
    Ok(())
}

/// Run a script in the page and give its JSON value. A thrown error fails.
pub(super) async fn evaluate<T: DeserializeOwned>(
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

/// The size of a frame of the viewer.
pub(super) fn frame_size(frame: Frame) -> (u32, u32) {
    match frame {
        Frame::Mobile => MOBILE,
        Frame::Desktop => DESKTOP,
        Frame::Reading => READING,
    }
}

/// The part of the page from its corner, of `size`, at scale 1.
fn clip(size: (u32, u32)) -> Clip {
    Clip {
        x: 0,
        y: 0,
        width: size.0,
        height: size.1,
        scale: 1,
    }
}

/// The frame of a component, as the viewer sizes it from the content box of
/// its document: on each axis twice the offset of the box plus its size,
/// rounded up, so the frame keeps the same margin on its far edges as on its
/// near edges. Each side is from 1 to 4,000 pixels, and the flag tells
/// whether a side was cut. No content box gives no frame.
fn component_frame(content: Option<ContentBox>) -> Option<((u32, u32), bool)> {
    let content = content?;
    let (width, cut_width) = side((2.0 * content.x + content.width).ceil());
    let (height, cut_height) = side((2.0 * content.y + content.height).ceil());
    Some(((width, height), cut_width || cut_height))
}

/// The content height from the frame height to 4,000 pixels.
fn full_page_clip(page: (u32, u32), content: f64) -> (Clip, bool) {
    let (height, cut) = side(content.ceil().max(f64::from(page.1)));
    (clip((page.0, height)), cut)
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
#[path = "_tests_/picture/mod.rs"]
mod picture_tests;
