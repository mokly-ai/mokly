//! The parse of `/proc/{pid}/stat` for each kind of process name.

use super::{ProcessIdentity, parse_stat};

#[test]
fn stat_fields_are_read_after_a_name_of_any_bytes() {
    for (name, bytes) in [
        ("not UTF-8", b"sleep-\xff".as_slice()),
        ("cut inside a character", b"fourteen-bytes\xc3"),
        ("holds a closing bracket", b"a) S 7 (b"),
    ] {
        let stat = [
            b"4242 (".as_slice(),
            bytes,
            b") S 17 4242 4242 0 -1 4194560 95 0 0 0 1 2 3 4 20 0 1 0 987654 2523136 135\n",
        ]
        .concat();
        let parsed = parse_stat(4242, &stat).map(|stat| (stat.identity, stat.parent));
        let identity = ProcessIdentity {
            pid: 4242,
            start: 987_654,
        };
        assert_eq!(parsed.ok(), Some((identity, 17)), "{name}");
    }
}
