//! The picture boundary and its Chromium implementation.

use std::error::Error as StdError;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_platform::processes::ProcessGroups;
use thiserror::Error;
use url::Url;

use crate::BoxFuture;
use crate::cause::root_cause;

use super::cdp::CdpError;
use super::launch::{self, Started};
use super::lookup::BrowserLookup;
use super::picture;

/// Makes the picture of one document of serve.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = BrowserCaptureMock))]
pub trait BrowserCapture: Send + Sync {
    /// Make one picture. The future owns what it needs, and a drop of the
    /// future ends its browser.
    fn capture(&self, request: PictureRequest)
    -> BoxFuture<'static, Result<Picture, CaptureError>>;
}

/// One picture to make.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PictureRequest {
    /// The address of the document on serve.
    pub url: Url,
    /// The frame of the viewer that the document lays out in first.
    pub frame: Frame,
    /// The colour scheme that the browser emulates.
    pub scheme: ColorScheme,
    /// How the picture takes its size.
    pub layout: Layout,
}

/// A frame of the viewer, which sets the size that a document lays out at.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Frame {
    /// The mobile frame, 390 × 844.
    Mobile,
    /// The desktop frame, 1280 × 800.
    Desktop,
    /// The widest reading frame, 760 × 800, of a page or a document that the
    /// call gives no viewport.
    Reading,
}

impl From<Viewport> for Frame {
    fn from(viewport: Viewport) -> Self {
        match viewport {
            Viewport::Mobile => Self::Mobile,
            Viewport::Desktop => Self::Desktop,
        }
    }
}

/// How a picture takes its size.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Layout {
    /// The frame, or the content height with `full_page`.
    Frame {
        /// Take the content height, from the frame height to 4,000 pixels.
        full_page: bool,
    },
    /// The frame of a component, as the viewer sizes it from the content box
    /// that the document has in the desktop frame.
    Component,
}

/// A PNG picture.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Picture {
    /// The PNG bytes in base64.
    pub png: String,
    /// The width in pixels.
    pub width: u32,
    /// The height in pixels.
    pub height: u32,
    /// Whether a side was cut at 4,000 pixels.
    pub cut: bool,
}

/// Why a picture failed.
#[derive(Debug, Error)]
pub enum CaptureError {
    /// `MOKLY_BROWSER` is set, but it names no absolute executable.
    #[error("[mokly-mcp/browser] MOKLY_BROWSER names no absolute executable")]
    BrowserSetting,
    /// No Chromium browser was found.
    #[error("[mokly-mcp/browser] no Chromium browser was found")]
    NoBrowser,
    /// The browser could not start.
    #[error("[mokly-mcp/browser] the browser {} could not start", .program.display())]
    Start {
        /// The browser executable.
        program: PathBuf,
        /// The cause.
        source: Box<dyn StdError + Send + Sync>,
    },
    /// The browser ended its pipe before it answered.
    #[error("[mokly-mcp/browser] the browser {} stopped before it answered", .program.display())]
    Stopped {
        /// The browser executable.
        program: PathBuf,
        /// The last line of the error output of the browser.
        line: Option<String>,
    },
    /// The browser could not load the document.
    #[error("[mokly-mcp/browser] the browser could not load {url}")]
    Load {
        /// The address of the document.
        url: Url,
        /// The error text of the browser, such as `net::ERR_CONNECTION_REFUSED`.
        error_text: String,
    },
    /// The browser refused a step of the picture or gave a wrong answer.
    #[error("[mokly-mcp/browser] the browser could not make the picture")]
    Picture {
        /// The protocol failure.
        source: CdpError,
    },
}

impl CaptureError {
    /// The text of the tool error.
    pub fn message(&self) -> String {
        match self {
            Self::BrowserSetting => {
                "MOKLY_BROWSER must be the absolute path of a Chromium executable.".into()
            }
            Self::NoBrowser => "No Chromium browser was found. Install Chromium or Google Chrome, or set MOKLY_BROWSER to the path of one.".into(),
            Self::Start { program, source } => format!(
                "The browser {} could not start: {}.",
                program.display(),
                root_cause(source.as_ref())
            ),
            Self::Stopped { program, line } => format!(
                "The browser {} stopped before it answered: {}.",
                program.display(),
                line.as_deref().unwrap_or("no output")
            ),
            Self::Load { url, error_text } => {
                format!("The browser could not load {url}: {error_text}.")
            }
            Self::Picture { source } => {
                format!("The browser could not make the picture: {}.", source.detail())
            }
        }
    }
}

/// Starts one headless Chromium for each picture.
pub struct ChromiumCapture {
    lookup: Arc<BrowserLookup>,
    groups: Arc<dyn ProcessGroups>,
}

impl ChromiumCapture {
    /// Find the browser with `lookup` at each picture, and own its processes
    /// with `groups`.
    pub fn new(lookup: BrowserLookup, groups: Arc<dyn ProcessGroups>) -> Self {
        Self {
            lookup: Arc::new(lookup),
            groups,
        }
    }
}

impl BrowserCapture for ChromiumCapture {
    fn capture(
        &self,
        request: PictureRequest,
    ) -> BoxFuture<'static, Result<Picture, CaptureError>> {
        let lookup = self.lookup.clone();
        let groups = self.groups.clone();
        Box::pin(async move {
            let program = lookup.find()?;
            let Started { mut cdp, run } = launch::start(&program, &groups)?;
            let taken = picture::take(&mut cdp, &request).await;
            let line = run.end().await;
            match taken {
                Ok(picture) => Ok(picture),
                Err(CdpError::Closed) => Err(CaptureError::Stopped { program, line }),
                Err(CdpError::Load { error_text }) => Err(CaptureError::Load {
                    url: request.url,
                    error_text,
                }),
                Err(source) => Err(CaptureError::Picture { source }),
            }
        })
    }
}

#[cfg(test)]
#[path = "_tests_/capture_tests.rs"]
mod capture_tests;
