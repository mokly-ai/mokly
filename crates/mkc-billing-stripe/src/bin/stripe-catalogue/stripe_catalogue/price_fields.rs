//! Catalogue-owned licensed and metered price fields.

use std::collections::BTreeMap;

use mkc_billing_interface::catalogue::TaxBehavior as ProviderTaxBehavior;
use mkc_billing_interface::catalogue_provider::{CreatePrice, RunId};
use mkc_domain::billing::{Catalogue, PRICE_SEAT_KIND_METADATA, SeatPrice, TaxBehavior};

pub(super) const REPLACED_PRICE_METADATA: &str = "mokly_replaces";

/// Catalogue-owned price fields independent of the resolved product ID.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct PriceFields {
    pub(crate) currency: String,
    pub(crate) unit_amount: i64,
    pub(crate) interval: String,
    pub(crate) usage_type: String,
    pub(crate) meter: Option<String>,
    pub(crate) tax_behavior: ProviderTaxBehavior,
    pub(crate) lookup_key: String,
    pub(crate) nickname: String,
    pub(crate) metadata: BTreeMap<String, String>,
}

impl PriceFields {
    /// Resolve provider write input after the intended product has an ID.
    pub(crate) fn create_input(
        &self,
        run: RunId,
        product: &str,
        replaces: Option<&str>,
    ) -> CreatePrice {
        let mut metadata = self.metadata.clone();
        if let Some(replaced) = replaces {
            metadata.insert(REPLACED_PRICE_METADATA.to_owned(), replaced.to_owned());
        }
        CreatePrice {
            run,
            product: product.to_owned(),
            currency: self.currency.clone(),
            unit_amount: self.unit_amount,
            interval: self.interval.clone(),
            usage_type: self.usage_type.clone(),
            meter: self.meter.clone(),
            tax_behavior: self.tax_behavior,
            lookup_key: self.lookup_key.clone(),
            nickname: self.nickname.clone(),
            metadata,
            replaces: replaces.map(str::to_owned),
        }
    }
}

pub(super) fn seat_fields(catalogue: &Catalogue, seat: &SeatPrice) -> PriceFields {
    PriceFields {
        currency: catalogue.currency.to_owned(),
        unit_amount: i64::from(seat.unit_amount_cents),
        interval: catalogue.interval.to_owned(),
        usage_type: catalogue.usage_type.to_owned(),
        meter: None,
        tax_behavior: provider_tax_behavior(seat.tax_behavior),
        lookup_key: seat.lookup_key.to_owned(),
        nickname: seat.nickname.to_owned(),
        metadata: price_metadata(seat),
    }
}

pub(super) fn overage_fields(catalogue: &Catalogue, meter: Option<String>) -> PriceFields {
    let overage = catalogue.overage;
    PriceFields {
        currency: catalogue.currency.to_owned(),
        unit_amount: i64::from(overage.unit_amount_cents),
        interval: catalogue.interval.to_owned(),
        usage_type: overage.usage_type.to_owned(),
        meter,
        tax_behavior: provider_tax_behavior(overage.tax_behavior),
        lookup_key: overage.lookup_key.to_owned(),
        nickname: overage.nickname.to_owned(),
        metadata: BTreeMap::new(),
    }
}

fn price_metadata(seat: &SeatPrice) -> BTreeMap<String, String> {
    BTreeMap::from([(
        PRICE_SEAT_KIND_METADATA.to_owned(),
        seat.kind.as_str().to_owned(),
    )])
}

fn provider_tax_behavior(value: TaxBehavior) -> ProviderTaxBehavior {
    match value {
        TaxBehavior::Exclusive => ProviderTaxBehavior::Exclusive,
        TaxBehavior::Inclusive => ProviderTaxBehavior::Inclusive,
        TaxBehavior::Unspecified => ProviderTaxBehavior::Unspecified,
    }
}
