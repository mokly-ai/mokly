//! A list that names no glob makes no file public.

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::policy::environment::ReadMock;

use super::public_files;

#[test]
fn a_list_of_comments_and_blank_lines_makes_no_file_public() {
    let environment = Unimock::new(ReadMock.some_call(matching!(_)).answers_arc(Arc::new(
        |_, _| Ok(b"# Public paths\n\n# none yet\n".to_vec()),
    )));
    assert!(public_files(&environment).unwrap().is_empty());
}
