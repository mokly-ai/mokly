//! The session title job of one API replica, from the title key setting.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_config::title_key::TitleKey;
use mkc_store_interface::store::Store;
use mkc_title_model::anthropic::{ANTHROPIC_ORIGIN, TRY_LIMIT, TitleModelFactory};
use mkc_title_model::model::TitleModel;
use tokio::sync::Notify;

use super::tries::ThreadSleeper;
use super::worker::{TitleJob, TitleWorker};

/// The title worker of one replica, and the wake that each start signals after its commit.
#[derive(Clone)]
pub(crate) struct Titles {
    pub(crate) worker: Arc<dyn TitleWorker>,
    pub(crate) wake: Arc<Notify>,
}

/// Compose the title job. No value of the title key stops the API.
pub(crate) fn compose(
    key: &TitleKey,
    models: &dyn TitleModelFactory,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
) -> Titles {
    Titles {
        worker: Arc::new(TitleJob {
            store,
            runtime,
            model: title_model(key, models),
            sleeper: Arc::new(ThreadSleeper),
        }),
        wake: Arc::new(Notify::new()),
    }
}

/// The model of the title calls. None, with one log line, when every title is the first line
/// of the first message.
pub(crate) fn title_model(
    key: &TitleKey,
    models: &dyn TitleModelFactory,
) -> Option<Arc<dyn TitleModel>> {
    match key {
        TitleKey::Off => {
            tracing::info!(
                "session titles use the first line of the first message: MKC_TITLE_KEY is not set"
            );
            None
        }
        TitleKey::Invalid => {
            tracing::warn!(
                "session titles use the first line of the first message: MKC_TITLE_KEY is not 1 \
                 to 4096 visible ASCII characters"
            );
            None
        }
        TitleKey::Set(key) => match models.build(ANTHROPIC_ORIGIN, key.expose(), TRY_LIMIT) {
            Ok(model) => Some(model),
            Err(error) => {
                tracing::warn!(
                    %error,
                    "session titles use the first line of the first message: the title model \
                     did not start"
                );
                None
            }
        },
    }
}
