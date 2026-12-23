//! The values that Mokly computes and prints unchanged.

use std::fmt::Display;
use std::net::SocketAddr;

/// A value that Mokly computes, such as a count, a duration, or an address.
/// Its text holds no text from outside Mokly, so the redactor never
/// changes it.
pub trait Computed: Display {}

/// Implements [`Computed`] for the integer primitives. The text of an integer
/// is a sign and digits that Mokly formats, so it cannot carry the text of a
/// secret, whatever the source of the number.
macro_rules! computed_integers {
    ($($integer:ty),*) => {
        $(impl Computed for $integer {})*
    };
}

computed_integers!(
    u8, u16, u32, u64, u128, usize, i8, i16, i32, i64, i128, isize
);

/// The text of a socket address is an IP address and a port that the
/// standard library writes from numbers: decimal and hex digits, dots,
/// colons, brackets, and a numeric IPv6 scope. It holds no text from outside
/// Mokly.
impl Computed for SocketAddr {}
