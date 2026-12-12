//! A further API on the harness database and Stripe double, as a new pod that a
//! rolling update starts beside the running one.

use std::fmt::Debug;
use std::mem;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use mkc_api::application::ApplicationFactory;
use mkc_domain::ids::OrganizationId;
use tracing::field::{Field, Visit};
use tracing::{Event, Subscriber};
use tracing_subscriber::layer::{Context, SubscriberExt};
use tracing_subscriber::{Layer, Registry};

use crate::test_server::{BoundListener, ServerThread};

use super::harness::{Harness, application_factory};
use super::harness_data::settings;
use super::stripe_factory::RecordedBillingFactory;
use super::test_runtime::TestRuntime;

impl Harness {
    /// Start a further API whose clock reads `at` and whose metered overage
    /// writes follow `overage_writes`, and stop it after its first seat pass
    /// has examined `organization`. Return the message of each event that the
    /// API logged while it composed its services, its startup overage check
    /// included.
    ///
    /// The seat loop of the API runs its first pass at once. The pass stamps
    /// the organization before it reaches the metered line, and the stop joins
    /// the API thread only after its runtime has let that running pass end.
    pub(super) fn serve_one_seat_pass(
        &self,
        overage_writes: bool,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Vec<String> {
        let listener = BoundListener::bind();
        let factory = application_factory(
            Arc::new(RecordedBillingFactory {
                origin: self.stripe.origin.clone(),
            }),
            Arc::new(TestRuntime::new(at)),
        );
        let settings = settings(
            self.database_url().to_owned(),
            listener.address,
            &self.stripe.origin,
            overage_writes,
        );
        let messages = Messages::default();
        let subscriber = Registry::default().with(messages.clone());
        let app =
            tracing::subscriber::with_default(subscriber, || factory.create(settings)).unwrap();
        {
            let _server = ServerThread::start_api(app, listener);
            self.wait_seats_checked(organization, at);
        }
        messages.take()
    }

    fn wait_seats_checked(&self, organization: OrganizationId, at: DateTime<Utc>) {
        let deadline = Instant::now() + Duration::from_secs(15);
        loop {
            let mut checked = None;
            self.queries(&mut |queries| {
                checked = queries
                    .billing_subscription(organization)
                    .unwrap()
                    .and_then(|subscription| subscription.seats_checked_at);
            });
            if checked == Some(at) {
                return;
            }
            assert!(
                Instant::now() < deadline,
                "no seat pass at {at} examined {organization}"
            );
            thread::sleep(Duration::from_millis(25));
        }
    }
}

/// The message of each event that the subscribing thread logs.
#[derive(Clone, Default)]
struct Messages(Arc<Mutex<Vec<String>>>);

impl Messages {
    fn take(&self) -> Vec<String> {
        mem::take(&mut self.0.lock().unwrap())
    }
}

impl<S: Subscriber> Layer<S> for Messages {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        let mut message = Message(None);
        event.record(&mut message);
        if let Some(text) = message.0 {
            self.0.lock().unwrap().push(text);
        }
    }
}

struct Message(Option<String>);

impl Visit for Message {
    fn record_debug(&mut self, field: &Field, value: &dyn Debug) {
        if field.name() == "message" {
            self.0 = Some(format!("{value:?}"));
        }
    }
}
