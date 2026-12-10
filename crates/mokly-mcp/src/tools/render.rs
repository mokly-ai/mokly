//! `render_entry`: the picture of one view as serve renders it now.

use std::time::Duration;

use mokly_model::axes::ColorScheme;
use serde_json::Value;
use tokio::time::timeout;

use crate::browser::{Frame, Picture, PictureRequest};

use super::errors::ToolError;
use super::output::ToolOutput;
use super::schema::ToolName;
use super::set::{self, Context};
use super::view::{self, Choice, RenderInput};

/// The limit of one picture, the start of its browser included.
const PICTURE_LIMIT: Duration = Duration::from_secs(120);

/// Choose the view, check its document on serve, and make its picture.
pub(super) async fn render(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let input: RenderInput = set::arguments(ToolName::RenderEntry, arguments)?;
    let origin = context.origin()?;
    let index = context.index(origin).await?;
    let choice = match view::choose(&index, &input) {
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
            path: input.path,
            status,
        });
    }
    let request = PictureRequest {
        url,
        frame: choice.frame,
        scheme: choice.scheme,
        layout: choice.layout,
    };
    let picture = {
        // The semaphore never closes, so each call gets its permit in turn.
        let _permit = context.pictures.acquire().await;
        match timeout(PICTURE_LIMIT, context.capture.capture(request)).await {
            Err(_) => return Err(ToolError::TimedOut),
            Ok(Err(source)) => return Err(ToolError::Capture { source }),
            Ok(Ok(picture)) => picture,
        }
    };
    let line = caption(&input.path, &choice, &picture, index.revision);
    let mut output = ToolOutput::picture(picture.png, line);
    context.append_failed_rebuild(origin, &mut output).await;
    Ok(output)
}

/// The line after the picture, such as
/// "example/screens/welcome · Desktop · Light · 1280 × 800 · revision 3". A
/// picture cut at 4,000 pixels says so, and then a picture of a browser
/// without the sandbox of Chromium says that it holds no content from other
/// sites.
fn caption(path: &str, choice: &Choice, picture: &Picture, revision: u64) -> String {
    let frame = match choice.frame {
        Frame::Mobile => "Mobile",
        Frame::Desktop => "Desktop",
        Frame::Reading => "Reading",
    };
    let scheme = match choice.scheme {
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
