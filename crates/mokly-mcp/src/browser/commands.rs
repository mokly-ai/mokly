//! The DevTools commands of a picture, and the parts of their answers that the
//! server reads.

use mokly_model::axes::ColorScheme;
use serde::{Deserialize, Serialize};

/// One DevTools command with its parameters.
#[derive(Debug, Serialize)]
#[serde(tag = "method", content = "params")]
pub(super) enum Command<'a> {
    /// Ask the browser for its version: the first command, which shows that
    /// the browser answers.
    #[serde(rename = "Browser.getVersion")]
    Version {},
    /// Open a page target.
    #[serde(rename = "Target.createTarget")]
    CreateTarget {
        /// The first address of the page.
        url: &'a str,
    },
    /// Attach a flat session to the page target.
    #[serde(rename = "Target.attachToTarget", rename_all = "camelCase")]
    AttachToTarget {
        /// The page target.
        target_id: &'a str,
        /// Use the session ID of each message, not nested messages.
        flatten: bool,
    },
    /// Send the page events.
    #[serde(rename = "Page.enable")]
    EnablePage {},
    /// Turn the scripts of the page off: a second guard beside the switch
    /// that turns scripts off in each renderer process of the browser.
    #[serde(rename = "Emulation.setScriptExecutionDisabled")]
    DisableScripts {
        /// True turns the scripts off.
        value: bool,
    },
    /// Set the layout size and the device scale factor.
    #[serde(
        rename = "Emulation.setDeviceMetricsOverride",
        rename_all = "camelCase"
    )]
    DeviceMetrics {
        /// The width in CSS pixels.
        width: u32,
        /// The height in CSS pixels.
        height: u32,
        /// The device scale factor.
        device_scale_factor: u32,
        /// Mobile emulation, off as in a frame of the viewer.
        mobile: bool,
    },
    /// Emulate the colour scheme of the view.
    #[serde(rename = "Emulation.setEmulatedMedia")]
    EmulatedMedia {
        /// The `prefers-color-scheme` feature.
        features: [MediaFeature; 1],
    },
    /// Load the document.
    #[serde(rename = "Page.navigate")]
    Navigate {
        /// The address of the document.
        url: &'a str,
    },
    /// Run a script in the main world of the page.
    #[serde(rename = "Runtime.evaluate", rename_all = "camelCase")]
    Evaluate {
        /// The script.
        expression: &'a str,
        /// Wait for a promise that the script returns.
        await_promise: bool,
        /// Give the result as a JSON value.
        return_by_value: bool,
    },
    /// Read the size of the content.
    #[serde(rename = "Page.getLayoutMetrics")]
    LayoutMetrics {},
    /// Take the PNG of a clip of the page.
    #[serde(rename = "Page.captureScreenshot", rename_all = "camelCase")]
    Screenshot {
        /// Always `png`.
        format: &'a str,
        /// The part of the page.
        clip: Clip,
        /// Take a clip that passes the frame.
        capture_beyond_viewport: bool,
    },
}

/// The emulated `prefers-color-scheme` media feature.
#[derive(Debug, Serialize)]
pub(super) struct MediaFeature {
    /// Always `prefers-color-scheme`.
    pub(super) name: &'static str,
    /// The scheme of the view.
    pub(super) value: ColorScheme,
}

/// A part of the page in whole CSS pixels, at scale 1.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub(super) struct Clip {
    pub(super) x: i64,
    pub(super) y: i64,
    pub(super) width: u32,
    pub(super) height: u32,
    pub(super) scale: u32,
}

/// The answer of `Target.createTarget`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct TargetCreated {
    pub(super) target_id: String,
}

/// The answer of `Target.attachToTarget`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Attached {
    pub(super) session_id: String,
}

/// The answer of `Page.navigate`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Navigated {
    pub(super) error_text: Option<String>,
}

/// The answer of `Runtime.evaluate` with a JSON value.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Evaluated<T> {
    pub(super) result: RemoteValue<T>,
    pub(super) exception_details: Option<ExceptionDetails>,
}

/// The value of an evaluation. A null or a thrown error gives no value.
#[derive(Debug, Deserialize)]
pub(super) struct RemoteValue<T> {
    pub(super) value: Option<T>,
}

/// The error that a script threw.
#[derive(Debug, Deserialize)]
pub(super) struct ExceptionDetails {
    pub(super) text: String,
    pub(super) exception: Option<ExceptionObject>,
}

/// The thrown value.
#[derive(Debug, Deserialize)]
pub(super) struct ExceptionObject {
    pub(super) description: Option<String>,
}

/// The content box of the page, in CSS pixels.
#[derive(Clone, Copy, Debug, Deserialize)]
pub(super) struct ContentBox {
    pub(super) x: f64,
    pub(super) y: f64,
    pub(super) width: f64,
    pub(super) height: f64,
}

/// The answer of `Page.getLayoutMetrics`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct LayoutMetrics {
    pub(super) css_content_size: ContentSize,
}

/// The size of the content.
#[derive(Debug, Deserialize)]
pub(super) struct ContentSize {
    pub(super) height: f64,
}

/// The answer of `Page.captureScreenshot`.
#[derive(Debug, Deserialize)]
pub(super) struct Screenshot {
    /// The PNG bytes in base64.
    pub(super) data: String,
}
