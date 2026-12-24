//! `render_entry`: the picture of one view as serve renders it now.

use std::future::Future;
use std::time::Duration;

use mokly_model::axes::ColorScheme;
use mokly_model::public_index::CatalogueReadModel;
use serde_json::Value;
use tokio::time::{Instant, timeout_at};

use crate::browser::{CaptureError, Frame, Picture, PictureRequest};
use crate::serve::ServeOrigin;

use super::errors::ToolError;
use super::output::ToolOutput;
use super::schema::ToolName;
use super::set::{self, Context};
use super::view::{self, RenderInput};

/// The limit of the pictures of one call, the start of each browser and each
/// retry included.
const PICTURE_LIMIT: Duration = Duration::from_secs(120);

/// Choose the view, check its document on serve, and make its picture. Then
/// read the index again. When serve has other render inputs than at the read
/// before the picture, or the read fails, take the picture again from the
/// newer index, within the limit of the pictures. So the picture and its line
/// show one state of serve.
pub(super) async fn render(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let input: RenderInput = set::arguments(ToolName::RenderEntry, arguments)?;
    let origin = context.origin()?;
    let mut index = context.index(origin).await?;
    let mut request = checked(context, origin, &input, &index).await?;
    let mut pictures = Pictures {
        context,
        deadline: None,
    };
    loop {
        let taken = pictures.take(request.clone()).await?;
        let after = context.index(origin).await;
        if let Ok(after) = &after
            && same_render_inputs(&index, after)
        {
            return answer(context, origin, input.path, &request, taken, index.revision).await;
        }
        (index, request) = pictures
            .within(again(context, origin, &input, after))
            .await?;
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

/// The index of a retry and the checked request of its view. A read after
/// the picture that failed gives no index, so the retry reads it again.
async fn again(
    context: &Context,
    origin: &ServeOrigin,
    input: &RenderInput,
    after: Result<CatalogueReadModel, ToolError>,
) -> Result<(CatalogueReadModel, PictureRequest), ToolError> {
    let index = match after {
        Ok(index) => index,
        Err(_) => context.index(origin).await?,
    };
    let request = checked(context, origin, input, &index).await?;
    Ok((index, request))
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

/// The pictures of one call. Each takes a picture slot, and all end at one
/// deadline, which the first picture sets when it starts. So the wait for
/// its slot does not count.
struct Pictures<'a> {
    context: &'a Context,
    deadline: Option<Instant>,
}

impl Pictures<'_> {
    /// Make one picture in a free slot before the deadline.
    async fn take(&mut self, request: PictureRequest) -> Result<Taken, ToolError> {
        // The semaphore never closes, so each call gets its permit in turn.
        let _permit = self.context.pictures.acquire().await;
        let deadline = *self
            .deadline
            .get_or_insert_with(|| Instant::now() + PICTURE_LIMIT);
        match timeout_at(deadline, self.context.capture.capture(request)).await {
            Err(_) => Err(ToolError::TimedOut),
            Ok(Ok(picture)) => Ok(Taken::Picture(picture)),
            Ok(Err(CaptureError::Status { status, .. })) => Ok(Taken::Status(status)),
            Ok(Err(source)) => Err(ToolError::Capture { source }),
        }
    }

    /// Run the reads of a retry before the deadline. A retry after the
    /// deadline does not start.
    async fn within<T>(
        &self,
        reads: impl Future<Output = Result<T, ToolError>>,
    ) -> Result<T, ToolError> {
        let Some(deadline) = self.deadline else {
            return reads.await;
        };
        if Instant::now() >= deadline {
            return Err(ToolError::TimedOut);
        }
        match timeout_at(deadline, reads).await {
            Err(_) => Err(ToolError::TimedOut),
            Ok(result) => result,
        }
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
