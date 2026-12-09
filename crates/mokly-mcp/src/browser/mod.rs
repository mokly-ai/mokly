//! Make the picture of one document with headless Chromium, driven over a
//! DevTools pipe.

mod capture;
mod cdp;
mod commands;
mod environment;
mod error_output;
mod frames;
mod launch;
mod lookup;
mod picture;
mod sandbox;
mod switches;

pub use capture::{
    BrowserCapture, CaptureError, ChromiumCapture, Frame, Layout, Picture, PictureRequest,
    ServerProcess,
};
pub use cdp::CdpError;
pub use lookup::{BrowserLookup, Executables, MACOS_BUNDLES, SystemExecutables};

#[cfg(any(test, feature = "mock"))]
pub use capture::BrowserCaptureMock;
#[cfg(any(test, feature = "mock"))]
pub use lookup::ExecutablesMock;
