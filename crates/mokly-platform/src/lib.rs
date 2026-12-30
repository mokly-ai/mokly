//! Operating-system boundaries used by output transactions and child runners.

#![warn(unreachable_pub)]

#[cfg(unix)]
pub mod descriptors;
pub mod error;
pub mod flush;
pub mod huge_pages;
pub mod links;
pub mod locks;
pub mod private_directory;
pub mod processes;
pub mod programs;
pub mod rename;
pub mod scratch_file;
#[cfg(unix)]
mod unix;
#[cfg(all(unix, any(target_os = "macos", test)))]
mod unix_group_members;
#[cfg(unix)]
mod unix_process_table;
#[cfg(unix)]
mod unix_process_tree;
pub mod volumes;
#[cfg(windows)]
mod windows;
