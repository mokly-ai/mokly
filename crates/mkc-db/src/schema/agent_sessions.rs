//! Diesel schema for the agent session migration tables.

diesel::table! {
    /// The `agent_sessions` table.
    agent_sessions (id) {
        /// The `id` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Uuid`.
        id -> Uuid,
        /// The `project_id` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Uuid`.
        project_id -> Uuid,
        /// The `branch` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Text`.
        branch -> Text,
        /// The `start_commit` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Text`.
        start_commit -> Text,
        /// The `start_publication_id` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Uuid`.
        start_publication_id -> Uuid,
        /// The `agent` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Text`.
        agent -> Text,
        /// The `starter_id` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Uuid`.
        starter_id -> Uuid,
        /// The `starter_name` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Text`.
        starter_name -> Text,
        /// The `created_at` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Timestamptz`.
        created_at -> Timestamptz,
        /// The `ended_at` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Timestamptz`.
        ended_at -> Nullable<Timestamptz>,
        /// The `end_cause` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Text`.
        end_cause -> Nullable<Text>,
        /// The `ended_by_id` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Uuid`.
        ended_by_id -> Nullable<Uuid>,
        /// The `ended_by_name` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Text`.
        ended_by_name -> Nullable<Text>,
        /// The `last_sequence` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Int8`.
        last_sequence -> Int8,
        /// The `runner_id` column of the `agent_sessions` table.
        ///
        /// Its SQL type is `Bytea`.
        runner_id -> Nullable<Bytea>,
    }
}

diesel::table! {
    /// The `agent_session_messages` table.
    agent_session_messages (session_id, id) {
        /// The `session_id` column of the `agent_session_messages` table.
        ///
        /// Its SQL type is `Uuid`.
        session_id -> Uuid,
        /// The `id` column of the `agent_session_messages` table.
        ///
        /// Its SQL type is `Uuid`.
        id -> Uuid,
        /// The `body` column of the `agent_session_messages` table.
        ///
        /// Its SQL type is `Bytea`.
        body -> Bytea,
    }
}

diesel::table! {
    /// The `agent_session_events` table.
    agent_session_events (session_id, sequence) {
        /// The `session_id` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Uuid`.
        session_id -> Uuid,
        /// The `sequence` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Int8`.
        sequence -> Int8,
        /// The `created_at` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Timestamptz`.
        created_at -> Timestamptz,
        /// The `kind` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Text`.
        kind -> Text,
        /// The `actor_id` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Uuid`.
        actor_id -> Nullable<Uuid>,
        /// The `actor_name` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Text`.
        actor_name -> Nullable<Text>,
        /// The `message_id` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Uuid`.
        message_id -> Nullable<Uuid>,
        /// The `end_cause` column of the `agent_session_events` table.
        ///
        /// Its SQL type is `Text`.
        end_cause -> Nullable<Text>,
    }
}

diesel::allow_tables_to_appear_in_same_query!(
    agent_sessions,
    agent_session_messages,
    agent_session_events,
);
