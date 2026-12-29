//! The picture boundary and its Chromium implementation.

use std::error::Error as StdError;
use std::ffi::OsString;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_platform::processes::ProcessGroups;
use thiserror::Error;
use url::Url;

use crate::BoxFuture;
use crate::cause::root_cause;

use super::cdp::{Cdp, CdpError};
use super::describe;
pub use super::describe::{DescribeRequest, Described, DescribedBox, DescribedPart, Region};
use super::launch::Started;
use super::lookup::BrowserLookup;
use super::picture;
use super::sandbox::Launcher;
use super::slots::PictureSlot;
use super::switches::Sandbox;

/// Makes the picture of one document of serve.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = BrowserCaptureMock))]
pub trait BrowserCapture: Send + Sync {
    /// Make one picture. The future owns what it needs, and a drop of the
    /// future ends its browser. The browser holds `slot` until it has ended,
    /// also after a drop of the future.
    fn capture(
        &self,
        request: PictureRequest,
        slot: PictureSlot,
    ) -> BoxFuture<'static, Result<Picture, CaptureError>>;

    /// Find a described element in one document, and describe it. `None`
    /// tells that no element matches. A drop of the future ends its browser,
    /// which holds `slot` as the browser of a picture does.
    fn describe(
        &self,
        request: DescribeRequest,
        slot: PictureSlot,
    ) -> BoxFuture<'static, Result<Option<Described>, CaptureError>>;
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
    /// Whether the browser of the picture ran without the sandbox of
    /// Chromium. Such a browser loads only the origin of serve, so the
    /// picture leaves out each image, font, style sheet and frame of another
    /// site.
    pub serve_only: bool,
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
        /// The error line of the browser: the last line of its error output
        /// that holds `:FATAL:`, or else its last line that holds text and
        /// does not end a stack trace.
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
    /// Serve answered the load of the browser with an HTTP status other than
    /// 200, so the page showed the error body of serve, not the document.
    #[error("[mokly-mcp/browser] serve answered {status} for {url}")]
    Status {
        /// The address of the document.
        url: Url,
        /// The HTTP status of the response.
        status: u16,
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
            Self::Status { url, status } => format!("Serve answered {status} for {url}."),
            Self::Picture { source } => {
                format!("The browser could not make the picture: {}.", source.detail())
            }
        }
    }
}

/// What the process of the server gives each browser that it starts. It
/// derives no `Debug`, because its environment can hold a credential.
#[derive(Clone)]
pub struct ServerProcess {
    /// The variables of the server's environment. Each browser gets only the
    /// ones that it needs.
    pub environment: Vec<(OsString, OsString)>,
    /// Whether the effective user of the server is root. Chromium refuses its
    /// sandbox as root, so each browser then starts without it.
    pub root: bool,
    /// The root of the checkout that the server works in, without symbolic links, when it
    /// works in one. The browsers write their temporary files outside it.
    pub checkout: Option<PathBuf>,
}

/// Starts one headless Chromium for each picture, in the sandbox of Chromium
/// while that sandbox can start. A browser without the sandbox reaches only
/// the origin of serve, and its picture has `serve_only`.
pub struct ChromiumCapture {
    lookup: Arc<BrowserLookup>,
    launcher: Arc<Launcher>,
}

impl ChromiumCapture {
    /// Find the browser with `lookup` at each picture, own its processes with
    /// `groups`, and start it with what `server` gives it.
    pub fn new(
        lookup: BrowserLookup,
        groups: Arc<dyn ProcessGroups>,
        server: ServerProcess,
    ) -> Self {
        Self {
            lookup: Arc::new(lookup),
            launcher: Arc::new(Launcher::new(groups, server)),
        }
    }
}

impl BrowserCapture for ChromiumCapture {
    fn capture(
        &self,
        request: PictureRequest,
        slot: PictureSlot,
    ) -> BoxFuture<'static, Result<Picture, CaptureError>> {
        let lookup = self.lookup.clone();
        let launcher = self.launcher.clone();
        Box::pin(async move {
            let url = request.url.clone();
            let (picture, sandbox) = run(&lookup, &launcher, url, slot, |cdp| {
                Box::pin(async move { picture::take(cdp, &request).await })
            })
            .await?;
            Ok(Picture {
                serve_only: sandbox == Sandbox::Off,
                ..picture
            })
        })
    }

    fn describe(
        &self,
        request: DescribeRequest,
        slot: PictureSlot,
    ) -> BoxFuture<'static, Result<Option<Described>, CaptureError>> {
        let lookup = self.lookup.clone();
        let launcher = self.launcher.clone();
        Box::pin(async move {
            let url = request.page.url.clone();
            let (described, _) = run(&lookup, &launcher, url, slot, |cdp| {
                Box::pin(async move { describe::describe(cdp, &request).await })
            })
            .await?;
            Ok(described)
        })
    }
}

/// Start a browser for the document at `url`, run `step` over its DevTools
/// pipe, and end the browser. Give the result with the sandbox of the
/// browser, or the error of the step.
async fn run<T>(
    lookup: &BrowserLookup,
    launcher: &Launcher,
    url: Url,
    slot: PictureSlot,
    step: impl for<'c> FnOnce(&'c mut Cdp) -> BoxFuture<'c, Result<T, CdpError>>,
) -> Result<(T, Sandbox), CaptureError> {
    let program = lookup.find()?;
    let Started {
        mut cdp,
        run,
        sandbox,
    } = launcher.start(&program, &url, &slot).await?;
    let done = step(&mut cdp).await;
    let line = run.end().await;
    match done {
        Ok(value) => Ok((value, sandbox)),
        Err(CdpError::Closed) => Err(CaptureError::Stopped { program, line }),
        Err(CdpError::Load { error_text }) => Err(CaptureError::Load { url, error_text }),
        Err(CdpError::Status { status }) => Err(CaptureError::Status { url, status }),
        Err(source) => Err(CaptureError::Picture { source }),
    }
}

#[cfg(test)]
#[path = "_tests_/capture_tests.rs"]
mod capture_tests;
