//! A picture that panics in a debug binary, for the process tests of `mokly mcp`.

use std::env;
use std::sync::Arc;

use mokly_mcp::BoxFuture;
use mokly_mcp::browser::{
    BrowserCapture, CaptureError, DescribeRequest, Described, Picture, PictureRequest, PictureSlot,
};

/// Panic at each picture with the text of `MOKLY_TEST_MCP_PANIC`, when it is set.
pub(crate) fn capture(inner: Arc<dyn BrowserCapture>) -> Arc<dyn BrowserCapture> {
    match env::var("MOKLY_TEST_MCP_PANIC") {
        Ok(text) => Arc::new(Panicking { inner, text }),
        Err(_) => inner,
    }
}

struct Panicking {
    inner: Arc<dyn BrowserCapture>,
    text: String,
}

impl BrowserCapture for Panicking {
    fn capture(
        &self,
        _: PictureRequest,
        _: PictureSlot,
    ) -> BoxFuture<'static, Result<Picture, CaptureError>> {
        let text = self.text.clone();
        Box::pin(async move { panic!("{text}") })
    }

    fn describe(
        &self,
        request: DescribeRequest,
        slot: PictureSlot,
    ) -> BoxFuture<'static, Result<Option<Described>, CaptureError>> {
        self.inner.describe(request, slot)
    }
}
