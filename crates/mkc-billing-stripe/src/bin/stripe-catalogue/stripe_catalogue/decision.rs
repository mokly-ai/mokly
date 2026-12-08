//! Pure product, price, and predecessor-sweep decisions.

use std::collections::BTreeMap;

use mkc_billing_interface::catalogue::Product;
use mkc_billing_interface::catalogue_provider::{CreateProduct, RunId, UpdatePrice, UpdateProduct};
use mkc_billing_interface::objects::Price;
use mkc_billing_interface::terms::{CATALOGUE_INTERVAL_COUNT, PriceTerms, price_terms_mismatch};
use mkc_domain::billing::{
    Catalogue, PRICE_SEAT_KIND_METADATA, PRODUCT_LOOKUP_KEY_METADATA, SeatPrice,
};

use super::price_fields::{PriceFields, seat_fields};

/// Reconciliation decision for the catalogue product.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum ProductDecision {
    Create(CreateProduct),
    Update {
        id: String,
        input: UpdateProduct,
    },
    Validated {
        id: String,
    },
    DuplicateActive {
        lookup_key: String,
        products: Vec<String>,
    },
}

/// Reconciliation decision for one catalogue price.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum PriceDecision {
    Create(PriceFields),
    Replace {
        predecessor: String,
        repair: Option<UpdatePrice>,
        fields: PriceFields,
    },
    Update {
        id: String,
        input: UpdatePrice,
    },
    Validated {
        id: String,
    },
}

/// Choose the one product identity and its necessary write, if any.
pub(crate) fn decide_product(
    catalogue: &Catalogue,
    products: &[Product],
    run: RunId,
) -> ProductDecision {
    let candidates: Vec<&Product> = products
        .iter()
        .filter(|product| {
            product
                .metadata
                .get(PRODUCT_LOOKUP_KEY_METADATA)
                .is_some_and(|key| key == catalogue.product.lookup_key)
        })
        .collect();
    let mut active: Vec<&Product> = candidates
        .iter()
        .copied()
        .filter(|product| product.active)
        .collect();
    if active.len() > 1 {
        let mut products: Vec<String> = active.drain(..).map(|item| item.id.clone()).collect();
        products.sort();
        return ProductDecision::DuplicateActive {
            lookup_key: catalogue.product.lookup_key.to_owned(),
            products,
        };
    }
    if let Some(product) = active.first() {
        return adopted_product(catalogue, product, run);
    }
    match candidates
        .into_iter()
        .filter(|product| !product.active)
        .max_by(|left, right| {
            left.created
                .cmp(&right.created)
                .then_with(|| left.id.cmp(&right.id))
        }) {
        Some(product) => ProductDecision::Update {
            id: product.id.clone(),
            input: product_update(catalogue, run),
        },
        None => ProductDecision::Create(product_create(catalogue, run)),
    }
}

/// Locate the active provider price returned for one stable lookup key.
pub(crate) fn find_price<'a>(prices: &'a [Price], lookup_key: &str) -> Option<&'a Price> {
    prices
        .iter()
        .find(|price| price.lookup_key.as_deref() == Some(lookup_key))
}

/// Compare one returned price with all catalogue-owned fields.
pub(crate) fn decide_price(
    catalogue: &Catalogue,
    seat: &SeatPrice,
    product_id: Option<&str>,
    price: Option<&Price>,
    run: RunId,
) -> PriceDecision {
    decide_fields(seat_fields(catalogue, seat), product_id, price, run)
}

pub(super) fn decide_fields(
    fields: PriceFields,
    product_id: Option<&str>,
    price: Option<&Price>,
    run: RunId,
) -> PriceDecision {
    let Some(price) = price else {
        return PriceDecision::Create(fields);
    };
    let repair = mutable_price_update(price, &fields, run.clone());
    if !immutable_price_matches(price, product_id, &fields) {
        return PriceDecision::Replace {
            predecessor: price.id.clone(),
            repair,
            fields,
        };
    }
    if let Some(input) = repair {
        return PriceDecision::Update {
            id: price.id.clone(),
            input,
        };
    }
    PriceDecision::Validated {
        id: price.id.clone(),
    }
}

fn mutable_price_update(price: &Price, fields: &PriceFields, run: RunId) -> Option<UpdatePrice> {
    let current_kind = price.metadata.get(PRICE_SEAT_KIND_METADATA);
    let intended_kind = fields.metadata.get(PRICE_SEAT_KIND_METADATA);
    let differs = price.nickname.as_deref() != Some(fields.nickname.as_str())
        || current_kind != intended_kind;
    differs.then(|| {
        let mut metadata = fields.metadata.clone();
        if intended_kind.is_none() && current_kind.is_some() {
            metadata.insert(PRICE_SEAT_KIND_METADATA.to_owned(), String::new());
        }
        UpdatePrice {
            run,
            nickname: Some(fields.nickname.clone()),
            metadata,
            active: None,
        }
    })
}

fn adopted_product(catalogue: &Catalogue, product: &Product, run: RunId) -> ProductDecision {
    let owned_name_differs = product.name != catalogue.product.name;
    let owned_identity_differs = product
        .metadata
        .get(PRODUCT_LOOKUP_KEY_METADATA)
        .is_none_or(|key| key != catalogue.product.lookup_key);
    if !product.active || owned_name_differs || owned_identity_differs {
        ProductDecision::Update {
            id: product.id.clone(),
            input: product_update(catalogue, run),
        }
    } else {
        ProductDecision::Validated {
            id: product.id.clone(),
        }
    }
}

fn immutable_price_matches(price: &Price, product_id: Option<&str>, fields: &PriceFields) -> bool {
    if fields.usage_type == "metered" {
        return price_terms_mismatch(
            price,
            product_id,
            PriceTerms {
                unit_amount: fields.unit_amount,
                currency: &fields.currency,
                interval: &fields.interval,
                interval_count: CATALOGUE_INTERVAL_COUNT,
                usage_type: &fields.usage_type,
                meter: fields.meter.as_deref(),
                tax_behavior: fields.tax_behavior,
            },
        )
        .is_none();
    }
    product_id.is_some_and(|product| price.product.id() == product)
        && price.currency == fields.currency
        && price.unit_amount == Some(fields.unit_amount)
        && price.recurring.as_ref().is_some_and(|recurring| {
            recurring.interval == fields.interval
                && recurring.usage_type == fields.usage_type
                && recurring.meter == fields.meter
                && (fields.usage_type != "metered" || fields.meter.is_some())
        })
        && price.tax_behavior == Some(fields.tax_behavior)
}

fn product_create(catalogue: &Catalogue, run: RunId) -> CreateProduct {
    CreateProduct {
        run,
        lookup_key: catalogue.product.lookup_key.to_owned(),
        name: catalogue.product.name.to_owned(),
        metadata: product_metadata(catalogue),
    }
}

fn product_update(catalogue: &Catalogue, run: RunId) -> UpdateProduct {
    UpdateProduct {
        run,
        name: catalogue.product.name.to_owned(),
        active: true,
        metadata: product_metadata(catalogue),
    }
}

fn product_metadata(catalogue: &Catalogue) -> BTreeMap<String, String> {
    BTreeMap::from([(
        PRODUCT_LOOKUP_KEY_METADATA.to_owned(),
        catalogue.product.lookup_key.to_owned(),
    )])
}
