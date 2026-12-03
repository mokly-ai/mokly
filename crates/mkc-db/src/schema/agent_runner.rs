//! Diesel schema for the agent session migration tables.

diesel::table! {
    /// The `agent_runner_states` table.
    agent_runner_states (runner_id) {
        /// The `runner_id` column of the `agent_runner_states` table.
        ///
        /// Its SQL type is `Bytea`.
        runner_id -> Bytea,
        /// The `state` column of the `agent_runner_states` table.
        ///
        /// Its SQL type is `Json`.
        state -> Json,
    }
}

diesel::table! {
    /// The `agent_runner_receipts` table.
    agent_runner_receipts (runner_id, stream_id, event_number) {
        /// The `runner_id` column of the `agent_runner_receipts` table.
        ///
        /// Its SQL type is `Bytea`.
        runner_id -> Bytea,
        /// The `stream_id` column of the `agent_runner_receipts` table.
        ///
        /// Its SQL type is `Bytea`.
        stream_id -> Bytea,
        /// The `event_number` column of the `agent_runner_receipts` table.
        ///
        /// Its SQL type is `Int8`.
        event_number -> Int8,
        /// The `receipt` column of the `agent_runner_receipts` table.
        ///
        /// Its SQL type is `Json`.
        receipt -> Json,
    }
}
