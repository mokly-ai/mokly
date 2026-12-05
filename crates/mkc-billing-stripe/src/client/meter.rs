//! Stripe transport for whole-cent agent overage reports.

use mkc_billing_interface::error::{Error, Result};
use mkc_billing_interface::http::Method;
use mkc_billing_interface::meter::ReportMeterEvent;
use serde::Deserialize;

use super::StripeClient;
use super::validation::{validate_idempotency_key, validate_required, validate_segment};

#[derive(Deserialize)]
struct MeterEventResponse {
    identifier: String,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-billing-stripe/client/meter] unexpected meter event identifier")]
struct UnconfirmedEvent;

impl StripeClient {
    pub(super) fn send_meter_event(&self, event: &ReportMeterEvent) -> Result<()> {
        validate_required(&event.event_name)?;
        validate_segment(&event.customer_id)?;
        validate_idempotency_key(&event.identifier)?;
        validate_idempotency_key(&event.idempotency_key)?;
        let response: MeterEventResponse = self.call(
            Method::Post,
            "/v1/billing/meter_events".into(),
            Some(event.idempotency_key.clone()),
            vec![
                ("event_name".into(), event.event_name.clone()),
                (
                    "payload[stripe_customer_id]".into(),
                    event.customer_id.clone(),
                ),
                ("payload[value]".into(), event.cents.to_string()),
                ("identifier".into(), event.identifier.clone()),
                ("timestamp".into(), event.timestamp.to_string()),
            ],
        )?;
        if response.identifier != event.identifier {
            return Err(Error::internal(UnconfirmedEvent));
        }
        Ok(())
    }
}
