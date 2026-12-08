//! Period dates selected from the licensed items of a Stripe subscription.

use chrono::{DateTime, Utc};
use mkc_billing_interface::objects::SubscriptionItem;

/// The latest period end and its corresponding start.
#[derive(Default)]
pub(crate) struct SubscriptionPeriod {
    /// Start of the selected item's period when Stripe supplied it.
    pub(crate) start: Option<DateTime<Utc>>,
    /// Latest period end reported by the licensed items.
    pub(crate) end: Option<DateTime<Utc>>,
}

impl SubscriptionPeriod {
    /// Consider a licensed item and retain the newest period.
    pub(crate) fn observe(&mut self, item: &SubscriptionItem) -> Option<()> {
        let end = DateTime::from_timestamp(item.current_period_end, 0)?;
        if self.end.is_none_or(|current| current < end)
            || (self.end == Some(end) && self.start.is_none())
        {
            self.end = Some(end);
            self.start = item
                .current_period_start
                .and_then(|start| DateTime::from_timestamp(start, 0))
                .filter(|start| *start < end);
        }
        Some(())
    }
}
