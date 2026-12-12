//! Runner command delivery through the configured application and its live relay.

use std::sync::Arc;

use mkc_api::agent_runners::TurnRunnerCommand;
use mkc_api::agent_runners::composition::compose;
use mkc_auth::runtime::RuntimeMock;
use mkc_config::secret_keys::{SecretKey, read_secret_keys};
use mkc_config::settings::EnvironmentMock;
use mkc_store_pg::connection::{PgStoreFactory, PgStores, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mokly_link::machine::{LinkMachine, Machine};
use mokly_link::socket::CloseCode;
use runner_protocol::commands::BuiltinCommand;
use runner_protocol::ids::CommandId;
use runner_protocol::turns::TurnControl;
use unimock::{MockFn, Unimock, matching};

use crate::application_fixture::HttpApi;
use crate::fixture::{Harness, SANDBOX, now};
use crate::machine_fixture::{board, guarded, serve_machine, target};
use crate::record_fixture::branch_of;

use super::runner_fixture::Runner;
use super::runner_turns::turn_command;

#[tokio::test]
async fn configured_api_sends_waiting_and_later_commands_over_a_held_link() {
    let database = Harness::new().unwrap();
    let environment = Unimock::new(
        EnvironmentMock::get
            .each_call(matching!("MKC_SECRET_KEYS"))
            .returns(Some(
                "test-key:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8".into(),
            )),
    );
    let keys = read_secret_keys(&environment).unwrap();
    let parts: Vec<_> = read_secret_keys(&environment)
        .unwrap()
        .into_iter()
        .map(SecretKey::into_parts)
        .collect();
    let PgStores { store, runners } = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect_stores(database.schema().scoped_url())
    .unwrap();
    let clock = Unimock::new(RuntimeMock::now.each_call(matching!()).returns(now()));
    let commands = compose(store, runners, &parts, Arc::new(clock))
        .unwrap()
        .unwrap()
        .commands;
    let queue = |command: TurnRunnerCommand| {
        database.transaction(|queries| commands.queue(queries, SANDBOX, command.clone()))
    };

    let api = HttpApi::start_with_secret_keys(&database, 2, keys).await;
    let grant = api.seed_grant(&database, SANDBOX, 73);
    let link = database
        .stored_links()
        .into_iter()
        .find(|link| link.sandbox_id == SANDBOX)
        .unwrap();
    let mut runner = Runner::new(&link.checkout_id);
    let turn = Box::new(turn_command());
    let stop = TurnControl {
        command_id: CommandId::new("stop-turn").unwrap(),
        thread_id: turn.thread_id.clone(),
        turn_id: turn.turn_id.clone(),
    };
    assert!(queue(TurnRunnerCommand::Turn(turn.clone())));

    let target = target(&api.exchange_url(), &grant);
    let socket = guarded(LinkMachine.dial(&target)).await.unwrap();
    let mut peer = serve_machine(socket, board(&branch_of(SANDBOX)));
    let mut channel = runner.open(&mut peer).await;
    runner
        .wait_for_confirmation(
            &mut channel,
            4,
            "the configured API to deliver the queued turn",
        )
        .await;
    assert_eq!(channel.commands, [BuiltinCommand::Turn(turn.clone())]);

    assert!(queue(TurnRunnerCommand::Stop(stop.clone())));
    runner
        .wait_for_commands(
            &mut channel,
            2,
            "the runner command dispatcher to deliver the later Stop",
        )
        .await;
    runner.finish_stopped_turn(&channel, &turn.turn_id).await;
    runner
        .wait_for_confirmation(
            &mut channel,
            5,
            "the configured API to confirm the stopped turn",
        )
        .await;
    assert_eq!(
        channel.commands,
        [BuiltinCommand::Turn(turn), BuiltinCommand::Stop(stop)]
    );

    api.stop().await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "configured API shutdown")
        .await;
}
