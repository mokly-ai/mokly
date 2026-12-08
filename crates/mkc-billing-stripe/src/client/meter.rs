//! Stripe transport for whole-cent agent overage reports.

use mkc_billing_interface::error::{Error, Result};
use mkc_billing_interface::http::Method;
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::terms::AGENT_OVERAGE_METER_TERMS;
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
                    format!(
                        "payload[{}]",
                        AGENT_OVERAGE_METER_TERMS.customer_payload_key
                    ),
                    event.customer_id.clone(),
                ),
                (
                    format!("payload[{}]", AGENT_OVERAGE_METER_TERMS.value_payload_key),
                    event.cents.to_string(),
                ),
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
