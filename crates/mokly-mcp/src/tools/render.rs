//! `render_entry`: the picture of one view as serve renders it now.

use std::future::Future;
use std::time::Duration;

use mokly_model::axes::ColorScheme;
use mokly_model::public_index::CatalogueReadModel;
use serde_json::Value;
use tokio::sync::{AcquireError, SemaphorePermit};
use tokio::time::{Instant, timeout_at};

use crate::browser::{CaptureError, Frame, Picture, PictureRequest};
use crate::serve::ServeOrigin;

use super::errors::ToolError;
use super::output::ToolOutput;
use super::schema::ToolName;
use super::set::{self, Context};
use super::view::{self, RenderInput};

/// The limit of the pictures of one call, from the slot of the first one. It
/// covers each browser and each retry, but not the index read after a picture.
const PICTURE_LIMIT: Duration = Duration::from_secs(120);

/// Choose the view, check its document on serve, and make its picture. Then
/// read the index again. When serve has other render inputs than at the read
/// before the picture, or the read fails, take the picture again from the
/// newer index, within the limit of the pictures. So the picture and its line
/// show one state of serve. The index read after a picture keeps its own
/// limit, so a picture that finished in time is not lost.
pub(super) async fn render(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let input: RenderInput = set::arguments(ToolName::RenderEntry, arguments)?;
    let origin = context.origin()?;
    let mut index = context.index(origin).await?;
    let mut request = checked(context, origin, &input, &index).await?;
    let slot = context.pictures.acquire().await;
    let deadline = Instant::now() + PICTURE_LIMIT;
    let mut taken = before(deadline, take(context, slot, request.clone())).await?;
    loop {
        let after = context.index(origin).await;
        if let Ok(after) = &after
            && same_render_inputs(&index, after)
        {
            return answer(context, origin, input.path, &request, taken, index.revision).await;
        }
        let retry = again(context, origin, &input, after, deadline);
        (index, request, taken) = before(deadline, retry).await?;
    }
}

/// The picture request of the view of the entry in `index`, after serve
/// answered 200 for its document.
pub(super) async fn checked(
    context: &Context,
    origin: &ServeOrigin,
    input: &RenderInput,
    index: &CatalogueReadModel,
) -> Result<PictureRequest, ToolError> {
    let choice = match view::choose(index, input) {
        Ok(choice) => choice,
        Err(source) => return Err(ToolError::Choice { source }),
    };
    let url = origin.document(&choice.route);
    let status = match context.serve.document(origin, &url).await {
        Ok(status) => status,
        Err(source) => return Err(ToolError::Serve { source }),
    };
    if status != 200 {
        return Err(ToolError::Document {
            path: input.path.clone(),
            status,
        });
    }
    Ok(PictureRequest {
        url,
        frame: choice.frame,
        scheme: choice.scheme,
        layout: choice.layout,
    })
}

/// A retry: its index, the checked request of its view, and what the browser
/// loaded. A read after the picture that failed gives no index, so the retry
/// reads it again. A slot that comes at the deadline starts no browser.
async fn again(
    context: &Context,
    origin: &ServeOrigin,
    input: &RenderInput,
    after: Result<CatalogueReadModel, ToolError>,
    deadline: Instant,
) -> Result<(CatalogueReadModel, PictureRequest, Taken), ToolError> {
    let index = match after {
        Ok(index) => index,
        Err(_) => context.index(origin).await?,
    };
    let request = checked(context, origin, input, &index).await?;
    let slot = context.pictures.acquire().await;
    if Instant::now() >= deadline {
        return Err(ToolError::TimedOut);
    }
    let taken = take(context, slot, request.clone()).await?;
    Ok((index, request, taken))
}

/// Whether two reads of the index show the same render inputs: the same run
/// of serve and the same render generation. Serve also raises the revision
/// for a Changes state and for the usage of a first render, which keep each
/// pixel, so the revision counts only for an index without a generation.
fn same_render_inputs(before: &CatalogueReadModel, after: &CatalogueReadModel) -> bool {
    before.deployment_id == after.deployment_id
        && match (&before.live, &after.live) {
            (Some(before), Some(after)) => before.generation == after.generation,
            _ => before.revision == after.revision,
        }
}

/// The answer of what the browser loaded: the picture with its line and the
/// rebuild line, or the error of the status that serve gave the browser.
async fn answer(
    context: &Context,
    origin: &ServeOrigin,
    path: String,
    request: &PictureRequest,
    taken: Taken,
    revision: u64,
) -> Result<ToolOutput, ToolError> {
    let picture = match taken {
        Taken::Picture(picture) => picture,
        Taken::Status(status) => return Err(ToolError::Document { path, status }),
    };
    let line = caption(&path, request, &picture, revision);
    let mut output = ToolOutput::picture(picture.png, line);
    context.append_rebuild_line(origin, &mut output).await;
    Ok(output)
}

/// What the browser loaded for a picture.
enum Taken {
    /// The picture of the document.
    Picture(Picture),
    /// Serve answered the load of the browser with this status, not 200.
    Status(u16),
}

/// A picture slot, which a picture holds while its browser runs. The
/// semaphore never closes, so each call gets its permit in turn.
type Slot<'a> = Result<SemaphorePermit<'a>, AcquireError>;

/// Make one picture in its slot.
async fn take(
    context: &Context,
    _slot: Slot<'_>,
    request: PictureRequest,
) -> Result<Taken, ToolError> {
    match context.capture.capture(request).await {
        Ok(picture) => Ok(Taken::Picture(picture)),
        Err(CaptureError::Status { status, .. }) => Ok(Taken::Status(status)),
        Err(source) => Err(ToolError::Capture { source }),
    }
}

/// Run `work` until the deadline. After the deadline it does not start.
async fn before<T>(
    deadline: Instant,
    work: impl Future<Output = Result<T, ToolError>>,
) -> Result<T, ToolError> {
    if Instant::now() >= deadline {
        return Err(ToolError::TimedOut);
    }
    match timeout_at(deadline, work).await {
        Err(_) => Err(ToolError::TimedOut),
        Ok(result) => result,
    }
}

/// The line after the picture, such as
/// "example/screens/welcome · Desktop · Light · 1280 × 800 · revision 3". A
/// picture cut at 4,000 pixels says so, and then a picture of a browser
/// without the sandbox of Chromium says that it holds no content from other
/// sites.
fn caption(path: &str, request: &PictureRequest, picture: &Picture, revision: u64) -> String {
    let frame = match request.frame {
        Frame::Mobile => "Mobile",
        Frame::Desktop => "Desktop",
        Frame::Reading => "Reading",
    };
    let scheme = match request.scheme {
        ColorScheme::Light => "Light",
        ColorScheme::Dark => "Dark",
    };
    let mut line = format!(
        "{path} · {frame} · {scheme} · {} × {} · revision {revision}",
        picture.width, picture.height
    );
    if picture.cut {
        line.push_str(" · cut at 4,000 pixels");
    }
    if picture.serve_only {
        line.push_str(" · without content from other sites");
    }
    line
}

#[cfg(test)]
#[path = "_tests_/render_tests.rs"]
mod render_tests;

#[cfg(test)]
#[path = "_tests_/pictures_tests.rs"]
mod pictures_tests;

#[cfg(test)]
#[path = "_tests_/render_fence/mod.rs"]
mod render_fence_tests;
