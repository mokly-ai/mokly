//! Suggest the public command closest to an unknown command.

use crate::fixed;
use crate::redaction::Fixed;

/// Return the public command closest to `candidate` when it is at most three
/// single-character edits away and no other command is as close.
pub(crate) fn closest_command(candidate: &str) -> Option<Fixed> {
    let mut distances: Vec<_> = [
        fixed!("init"),
        fixed!("serve"),
        fixed!("build"),
        fixed!("publish"),
        fixed!("login"),
        fixed!("logout"),
    ]
    .into_iter()
    .map(|command| (distance(candidate, command.as_str()), command))
    .collect();
    distances.sort_unstable();
    if distances[0].0 <= 3 && distances[0].0 < distances[1].0 {
        Some(distances[0].1)
    } else {
        None
    }
}

/// Count the single-character edits that turn `left` into `right`.
fn distance(left: &str, right: &str) -> usize {
    let right: Vec<_> = right.chars().collect();
    let mut row: Vec<_> = (0..=right.len()).collect();
    for (index, left) in left.chars().enumerate() {
        let mut next = vec![index + 1];
        for (column, right) in right.iter().enumerate() {
            next.push(
                (row[column] + usize::from(left != *right))
                    .min(row[column + 1] + 1)
                    .min(next[column] + 1),
            );
        }
        row = next;
    }
    row[right.len()]
}
