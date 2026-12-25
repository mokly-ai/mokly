//! `render_entry`: the picture of one view as serve renders it now.

use std::future::{Future, poll_fn};
use std::pin::pin;
use std::task::Poll;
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
/// limit, so a picture that finished in time is not lost. A picture that is not
/// the answer drops before its retry.
pub(super) async fn render(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let input: RenderInput = set::arguments(ToolName::RenderEntry, arguments)?;
    let origin = context.origin()?;
    let index = context.index(origin).await?;
    let request = checked(context, origin, &input, &index).await?;
    let slot = context.pictures.acquire().await;
    let deadline = Instant::now() + PICTURE_LIMIT;
    let mut attempt = before(deadline, take(context, slot, index, request)).await?;
    loop {
        let after = {
            let made = attempt;
            let after = context.index(origin).await;
            if let Ok(after) = &after
                && same_render_inputs(&made.index, after)
            {
                return answer(context, origin, input.path, made).await;
            }
            after
        };
        attempt = before(deadline, again(context, origin, &input, after)).await?;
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

/// Take the picture again from the index read after the last one. A read that
/// failed gives no index, so the retry reads it again.
async fn again(
    context: &Context,
    origin: &ServeOrigin,
    input: &RenderInput,
    after: Result<CatalogueReadModel, ToolError>,
) -> Result<Attempt, ToolError> {
    let index = match after {
        Ok(index) => index,
        Err(_) => context.index(origin).await?,
    };
    let request = checked(context, origin, input, &index).await?;
    let slot = context.pictures.acquire().await;
    take(context, slot, index, request).await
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
    made: Attempt,
) -> Result<ToolOutput, ToolError> {
    let picture = match made.taken {
        Taken::Picture(picture) => picture,
        Taken::Status(status) => return Err(ToolError::Document { path, status }),
    };
    let line = caption(&path, &made.request, &picture, made.index.revision);
    let mut output = ToolOutput::picture(picture.png, line);
    context.append_rebuild_line(origin, &mut output).await;
    Ok(output)
}

/// One picture of a call, with the index and the request that it was made from.
struct Attempt {
    index: CatalogueReadModel,
    request: PictureRequest,
    taken: Taken,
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
    index: CatalogueReadModel,
    request: PictureRequest,
) -> Result<Attempt, ToolError> {
    let taken = match context.capture.capture(request.clone()).await {
        Ok(picture) => Taken::Picture(picture),
        Err(CaptureError::Status { status, .. }) => Taken::Status(status),
        Err(source) => return Err(ToolError::Capture { source }),
    };
    Ok(Attempt {
        index,
        request,
        taken,
    })
}

/// Run `work` until the deadline. Each step of the work reads the clock first,
/// so work that can go on only at the deadline, such as a picture whose slot
/// frees late, starts no browser.
async fn before<T>(
    deadline: Instant,
    work: impl Future<Output = Result<T, ToolError>>,
) -> Result<T, ToolError> {
    let mut work = pin!(work);
    let in_time = poll_fn(|cx| {
        if Instant::now() >= deadline {
            return Poll::Ready(Err(ToolError::TimedOut));
        }
        work.as_mut().poll(cx)
    });
    match timeout_at(deadline, in_time).await {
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
