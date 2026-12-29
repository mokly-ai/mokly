//! Make the picture of one document with headless Chromium, driven over a
//! DevTools pipe.

mod capture;
mod cdp;
mod commands;
mod describe;
mod element_script;
mod environment;
mod error_output;
mod frames;
mod launch;
mod lookup;
mod picture;
mod sandbox;
mod slots;
mod switches;
mod temporary_folder;

pub use capture::{
    BrowserCapture, CaptureError, ChromiumCapture, DescribeRequest, Described, DescribedBox,
    DescribedPart, Frame, Layout, Picture, PictureRequest, Region, ServerProcess,
};
pub use cdp::CdpError;
pub use lookup::{BrowserLookup, Executables, MACOS_BUNDLES, SystemExecutables};
pub use slots::{PictureSlot, PictureSlots};

#[cfg(any(test, feature = "mock"))]
pub use capture::BrowserCaptureMock;
#[cfg(any(test, feature = "mock"))]
pub use lookup::ExecutablesMock;
