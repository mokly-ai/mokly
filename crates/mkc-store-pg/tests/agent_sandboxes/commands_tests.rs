//! The runner command queue of each sandbox record.

use diesel::connection::SimpleConnection;
use mkc_store_interface::agent_runner_commands::{NewRunnerCommand, QueuedRunnerCommand};
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use uuid::Uuid;

use super::support::{Database, branch, database, new_sandbox, time};

/// The records of branches 1 and 2.
fn two_records(database: &Database) -> (Uuid, Uuid) {
    let (first, second) = (
        new_sandbox(1, branch(1), time(0)),
        new_sandbox(2, branch(2), time(0)),
    );
    database.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&first)?);
        queries.insert_agent_branch_sandbox(&second)
    });
    (first.id, second.id)
}

fn command(sandbox: Uuid, id: &str, turn: &str, sealed: u8) -> NewRunnerCommand {
    NewRunnerCommand {
        sandbox_id: sandbox,
        command_id: id.into(),
        turn_id: turn.into(),
        secret_key_id: "key-1".into(),
        sealed: vec![sealed],
        created_at: time(1),
    }
}

/// The command ID, turn ID and sealed bytes of each waiting command of `sandbox`, in queue order.
fn waiting(database: &Database, sandbox: Uuid) -> Vec<(String, String, Vec<u8>)> {
    database
        .write(|queries| queries.waiting_agent_runner_commands(sandbox))
        .into_iter()
        .map(|queued: QueuedRunnerCommand| (queued.command_id, queued.turn_id, queued.sealed))
        .collect()
}

fn row(id: &str, turn: &str, sealed: u8) -> (String, String, Vec<u8>) {
    (id.into(), turn.into(), vec![sealed])
}

/// Two writes of an indexed column of the first command move its row behind the others in the
/// table, so only the queue order reads it first.
#[test]
fn waiting_commands_read_in_queue_order_and_a_repeated_command_id_changes_nothing() {
    let database = database();
    let (first, second) = two_records(&database);
    let queued = database.write(|queries| {
        Ok([
            queries.queue_agent_runner_command(&command(first, "c", "turn-1", 1))?,
            queries.queue_agent_runner_command(&command(first, "a", "turn-1", 2))?,
            queries.queue_agent_runner_command(&command(first, "c", "turn-2", 3))?,
            queries.queue_agent_runner_command(&command(second, "c", "turn-1", 4))?,
            queries.queue_agent_runner_command(&command(first, "b", "turn-2", 5))?,
        ])
    });
    assert_eq!(queued, [true, true, false, true, true]);
    database
        .connection()
        .batch_execute(
            "UPDATE agent_runner_commands SET turn_id = 'moved' WHERE sealed = '\\x01';
             UPDATE agent_runner_commands SET turn_id = 'turn-1' WHERE sealed = '\\x01';",
        )
        .unwrap();

    assert_eq!(
        waiting(&database, first),
        [
            row("c", "turn-1", 1),
            row("a", "turn-1", 2),
            row("b", "turn-2", 5)
        ]
    );
    assert_eq!(waiting(&database, second), [row("c", "turn-1", 4)]);
}

#[test]
fn the_end_of_a_sandbox_record_deletes_its_waiting_commands() {
    let database = database();
    let (first, second) = two_records(&database);
    database.write(|queries| {
        assert!(queries.queue_agent_runner_command(&command(first, "a", "turn-1", 1))?);
        assert!(queries.queue_agent_runner_command(&command(first, "b", "turn-2", 2))?);
        queries.queue_agent_runner_command(&command(second, "a", "turn-1", 3))
    });

    let ended = database.write(|queries| {
        queries.end_agent_branch_sandbox(first, time(2), SandboxEndCause::Lost, Uuid::from_u128(9))
    });
    assert!(ended);
    assert_eq!(waiting(&database, first), []);
    assert_eq!(waiting(&database, second), [row("a", "turn-1", 3)]);
}

#[test]
fn deleting_a_waiting_command_matches_both_the_sandbox_and_queue_id() {
    let database = database();
    let (first, second) = two_records(&database);
    let id = database.write(|queries| {
        assert!(queries.queue_agent_runner_command(&command(first, "a", "turn-1", 1))?);
        assert!(queries.queue_agent_runner_command(&command(first, "b", "turn-1", 2))?);
        assert!(queries.queue_agent_runner_command(&command(second, "a", "turn-1", 3))?);
        Ok(queries.waiting_agent_runner_commands(first)?[0].id)
    });

    database.write(|queries| queries.delete_waiting_agent_runner_command(second, id));
    assert_eq!(
        waiting(&database, first),
        [row("a", "turn-1", 1), row("b", "turn-1", 2)]
    );
    assert_eq!(waiting(&database, second), [row("a", "turn-1", 3)]);
    database.write(|queries| queries.delete_waiting_agent_runner_command(first, id));
    assert_eq!(waiting(&database, first), [row("b", "turn-1", 2)]);
    assert_eq!(waiting(&database, second), [row("a", "turn-1", 3)]);
}
