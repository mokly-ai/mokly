//! Open pull request: open an agent branch's pull request with the GitHub
//! token of the member who presses it.
//!
//! The blocking admission checks the role that a start needs, the branch, the
//! repository access rule and the reader's kept grant, in that order, and it
//! reads the head, the start branch and the title. The async part then asks
//! the token source for a fresh token of the grant. A blocking task opens the
//! pull request on GitHub with that token, or finds the open one, and stores
//! GitHub's answer as the pull request's observation, so that the branch read
//! shows it at once. `flow` holds the GitHub calls of one press and
//! `refusal` maps every refusal of the route to its answer.

mod flow;
mod open;
mod refusal;
pub(crate) mod service;
mod title;
