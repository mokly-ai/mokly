//! Preserve public refusals while letting the store retry serializable work.

use mkc_store_interface::store::Queries;

use crate::api_transaction;
use crate::error::Result;

use super::service::BuildsService;

impl BuildsService {
    pub(super) fn transact(
        &self,
        read_only: bool,
        operation: &mut dyn FnMut(&mut dyn Queries) -> Result<()>,
    ) -> Result<()> {
        let context = if read_only {
            "read build API state"
        } else {
            "commit build API work"
        };
        api_transaction::run(self.store.as_ref(), read_only, context, operation)
    }
}
