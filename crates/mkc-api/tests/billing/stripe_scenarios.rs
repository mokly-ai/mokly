//! Price and meter scenarios that the loopback Stripe API serves.

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) enum PriceScenario {
    #[default]
    Complete,
    MissingEditor,
    WrongEditorAmount,
    Replaced,
    VerifiedOverage,
    RetryingOverage,
    OverageQuantityTransform,
    OverageIntervalCount,
    InvalidMeter,
    InvalidMeterWindow,
    InvalidMeterPayload,
}

impl PriceScenario {
    pub(super) fn includes_overage_price(self) -> bool {
        matches!(
            self,
            Self::VerifiedOverage
                | Self::RetryingOverage
                | Self::OverageQuantityTransform
                | Self::OverageIntervalCount
                | Self::InvalidMeter
                | Self::InvalidMeterWindow
                | Self::InvalidMeterPayload
        )
    }
}
