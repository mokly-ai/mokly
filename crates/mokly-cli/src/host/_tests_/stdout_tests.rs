//! Check stdout coalescing and the exact budget for waiting answers.

use super::{Enqueued, Pending, Rule, WaitingLines};

#[test]
fn host_waiting_states_move_to_the_end_after_answers() {
    let mut waiting = WaitingLines::default();
    for (rule, line) in [
        (
            Rule::Keep,
            "{\"type\":\"hello\",\"hostVersion\":1,\"version\":\"1.2.3\"}\n",
        ),
        (
            Rule::Serve,
            "{\"type\":\"serve\",\"state\":\"failed\",\"retryInSeconds\":1,\"message\":null}\n",
        ),
        (Rule::Branch, "{\"type\":\"branch\",\"branch\":\"main\"}\n"),
        (
            Rule::Answer,
            "{\"type\":\"answer\",\"id\":\"a\",\"result\":null,\"error\":null}\n",
        ),
        (Rule::Serve, "{\"type\":\"serve\",\"state\":\"starting\"}\n"),
        (
            Rule::Branch,
            "{\"type\":\"branch\",\"branch\":\"feature\"}\n",
        ),
        (
            Rule::Answer,
            "{\"type\":\"answer\",\"id\":\"b\",\"result\":null,\"error\":null}\n",
        ),
        (Rule::Keep, "{\"type\":\"goodbye\"}\n"),
    ] {
        waiting.push(rule, line.as_bytes().to_vec());
    }

    let text: Vec<_> = std::iter::from_fn(|| waiting.take())
        .map(|line| String::from_utf8(line.into_vec()).unwrap())
        .collect();
    assert_eq!(
        text,
        [
            "{\"type\":\"hello\",\"hostVersion\":1,\"version\":\"1.2.3\"}\n",
            "{\"type\":\"answer\",\"id\":\"a\",\"result\":null,\"error\":null}\n",
            "{\"type\":\"serve\",\"state\":\"starting\"}\n",
            "{\"type\":\"branch\",\"branch\":\"feature\"}\n",
            "{\"type\":\"answer\",\"id\":\"b\",\"result\":null,\"error\":null}\n",
            "{\"type\":\"goodbye\"}\n",
        ],
    );
}

#[test]
fn host_answer_budget_counts_waiting_bytes_through_the_lf() {
    let mut waiting = WaitingLines::default();
    let mut answer = vec![b'a'; 1_048_575];
    answer.push(b'\n');
    for _ in 0..16 {
        assert_eq!(
            waiting.push(Rule::Answer, answer.clone()),
            Enqueued::Continue
        );
    }
    assert_eq!(
        waiting.push(Rule::Keep, b"{\"type\":\"goodbye\"}\n".to_vec()),
        Enqueued::Continue,
    );
    assert_eq!(
        waiting.push(Rule::Answer, b"a\n".to_vec()),
        Enqueued::AnswerBudgetExceeded,
    );
    let in_flight = waiting.take().unwrap();
    assert_eq!(&*in_flight, answer);
    assert_eq!(
        waiting.push(Rule::Answer, b"b\n".to_vec()),
        Enqueued::Continue,
    );
}
