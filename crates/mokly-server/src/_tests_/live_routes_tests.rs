use super::frame_policy;

#[test]
fn the_live_port_lets_only_itself_and_the_shell_frame_it() {
    let policy = frame_policy(4100);
    assert_eq!(
        policy,
        "frame-ancestors 'self' http://127.0.0.1:4100 http://localhost:4100; form-action 'none'"
    );
    let ancestors = policy
        .split(';')
        .next()
        .unwrap()
        .split_whitespace()
        .skip(1)
        .collect::<Vec<_>>();
    // A third origin, such as another port of the same host, cannot frame it.
    assert!(!ancestors.contains(&"http://127.0.0.1:4200"));
    assert!(!ancestors.contains(&"*"));
    assert_eq!(ancestors.len(), 3);
}
