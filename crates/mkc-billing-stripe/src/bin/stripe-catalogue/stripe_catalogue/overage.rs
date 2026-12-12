//! Reconcile the agent overage meter and its price.

use mkc_billing_interface::meter::{Meter, MeterStatus};
use mkc_billing_interface::terms::AGENT_OVERAGE_METER_TERMS;
use mkc_domain::billing::{Catalogue, OveragePrice};

use super::decision::{decide_fields, find_price};
use super::price_fields::overage_fields;
use super::report::{ErrorLine, ObjectAction, ProviderOperation, ReportLine};
use super::sync::{ProviderCatalogueSync, RunState, provider_result};

impl ProviderCatalogueSync {
    pub(super) fn reconcile_overage(
        &self,
        catalogue: &Catalogue,
        product: Option<&str>,
        apply: bool,
        state: &mut RunState,
    ) -> Result<(), ErrorLine> {
        let expected = catalogue.overage;
        let meter = self.resolve_meter(expected, apply, state)?;
        let prices = provider_result(
            self.billing_provider
                .list_prices_by_lookup_keys(&[expected.lookup_key.to_owned()]),
            ProviderOperation::ListPrices,
            expected.lookup_key,
        )?;
        let decision = decide_fields(
            overage_fields(catalogue, meter),
            product,
            find_price(&prices, expected.lookup_key),
            state.run.clone(),
        );
        self.reconcile_price(
            expected.lookup_key,
            product.unwrap_or_default(),
            decision,
            apply,
            state,
        )
    }

    fn resolve_meter(
        &self,
        expected: OveragePrice,
        apply: bool,
        state: &mut RunState,
    ) -> Result<Option<String>, ErrorLine> {
        let event_name = expected.meter_event_name;
        let mut candidates = provider_result(
            self.catalogue_provider.list_active_meters(),
            ProviderOperation::ListMeters,
            event_name,
        )?;
        candidates
            .retain(|meter| meter.status == MeterStatus::Active && meter.event_name == event_name);
        let (id, action) = match candidates.as_slice() {
            [] if apply => {
                let meter = provider_result(
                    self.catalogue_provider.create_meter(
                        &state.run,
                        event_name,
                        expected.meter_display_name,
                    ),
                    ProviderOperation::MeterCreate,
                    event_name,
                )?;
                check_meter(&meter, event_name)?;
                (Some(meter.id.clone()), ObjectAction::Created(meter.id))
            }
            [] => (None, ObjectAction::WouldCreate),
            [meter] => {
                check_meter(meter, event_name)?;
                let action =
                    self.reconcile_meter_name(meter, expected.meter_display_name, apply, state)?;
                (Some(meter.id.clone()), action)
            }
            _ => {
                let mut meters: Vec<_> = candidates.into_iter().map(|meter| meter.id).collect();
                meters.sort();
                return Err(ErrorLine::DuplicateActiveMeters {
                    event_name: event_name.to_owned(),
                    meters,
                });
            }
        };
        state.lines.push(ReportLine::Meter {
            event_name: event_name.to_owned(),
            action,
        });
        Ok(id)
    }

    fn reconcile_meter_name(
        &self,
        meter: &Meter,
        name: &str,
        apply: bool,
        state: &RunState,
    ) -> Result<ObjectAction, ErrorLine> {
        if meter.display_name == name {
            return Ok(ObjectAction::Validated(meter.id.clone()));
        }
        if !apply {
            return Ok(ObjectAction::WouldUpdate(meter.id.clone()));
        }
        let updated = provider_result(
            self.catalogue_provider
                .update_meter(&state.run, &meter.id, name),
            ProviderOperation::MeterUpdate,
            &meter.id,
        )?;
        check_meter(&updated, &meter.event_name)?;
        if updated.id != meter.id {
            return Err(ErrorLine::IncompatibleMeter {
                id: meter.id.clone(),
                field: "id",
            });
        }
        Ok(ObjectAction::Updated(updated.id))
    }
}

fn check_meter(meter: &Meter, event_name: &str) -> Result<(), ErrorLine> {
    for (matches, field) in [
        (!meter.id.is_empty(), "id"),
        (meter.event_name == event_name, "event_name"),
        (meter.status == MeterStatus::Active, "status"),
    ] {
        if !matches {
            return Err(ErrorLine::IncompatibleMeter {
                id: meter.id.clone(),
                field,
            });
        }
    }
    if let Some(field) = AGENT_OVERAGE_METER_TERMS.mismatch(meter) {
        return Err(ErrorLine::IncompatibleMeter {
            id: meter.id.clone(),
            field,
        });
    }
    Ok(())
}
