//! The offline report for the licensed seat catalogue.

use mkc_domain::billing::Catalogue;

use super::report::ReportLine;

pub(super) fn intended_lines(catalogue: &Catalogue) -> Vec<ReportLine> {
    let mut lines = vec![ReportLine::IntendedProduct {
        key: catalogue.product.lookup_key.to_owned(),
        name: catalogue.product.name.to_owned(),
    }];
    lines.extend(
        catalogue
            .seats
            .iter()
            .map(|seat| ReportLine::IntendedPrice {
                key: seat.lookup_key.to_owned(),
                product: catalogue.product.lookup_key.to_owned(),
                currency: catalogue.currency.to_owned(),
                unit_amount: i64::from(seat.unit_amount_cents),
                interval: catalogue.interval.to_owned(),
                usage_type: catalogue.usage_type.to_owned(),
                tax_behavior: seat.tax_behavior.as_str().to_owned(),
                nickname: seat.nickname.to_owned(),
                seat_kind: seat.kind.as_str().to_owned(),
            }),
    );
    lines
}
