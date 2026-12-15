//! Lossless stylesheet storage admits only text that fits the remaining budget.

use std::io::{self, Read};

use super::{StylesheetTexts, compress_within};

const ROUTE: &str = "styles/a.css";

#[test]
fn keeps_stylesheet_bytes_and_digest() {
    let mut texts = StylesheetTexts::new(384);
    texts.keep("styles/a.css", "p { color: red; }\n");

    assert_eq!(
        texts.text("styles/a.css").as_deref(),
        Some(b"p { color: red; }\n".as_slice())
    );
    assert_eq!(
        texts
            .get("styles/a.css")
            .map(|stylesheet| stylesheet.digest),
        Some("e3cb12cb52fed2918132bdd7428839eb305c5e27758619a90307a752e2a87b9c".into())
    );
}

#[test]
fn keeps_a_stylesheet_at_the_exact_limit_and_rejects_one_byte_below() {
    // On 64-bit targets, the entry, route, digest and zlib text take 64 + 12 + 64 + 26 = 166 bytes.
    let mut fits = StylesheetTexts::new(166);
    fits.keep(ROUTE, "p { color: red; }\n");
    assert_eq!(
        fits.text(ROUTE).as_deref(),
        Some(b"p { color: red; }\n".as_slice())
    );

    let mut short = StylesheetTexts::new(165);
    short.keep(ROUTE, "p { color: red; }\n");
    assert!(short.get(ROUTE).is_none());
}

#[test]
fn oversized_compressed_stylesheet_stops_reading_early() {
    let total = 4 * 1024 * 1024;
    let mut input = CountingNoise {
        state: 1,
        total,
        bytes_read: 0,
    };

    assert_eq!(compress_within(&mut input, 4 * 1024), None);
    // The encoder buffers tens of KiB before it writes. One eighth leaves ample room.
    assert!(
        input.bytes_read <= total / 8,
        "encoder read {} bytes with a 4 KiB output limit",
        input.bytes_read
    );
}

struct CountingNoise {
    state: u32,
    total: usize,
    bytes_read: usize,
}

impl Read for CountingNoise {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let length = buffer.len().min(self.total - self.bytes_read);
        for byte in &mut buffer[..length] {
            self.state ^= self.state << 13;
            self.state ^= self.state >> 17;
            self.state ^= self.state << 5;
            *byte = self.state.to_le_bytes()[0];
        }
        self.bytes_read += length;
        Ok(length)
    }
}

#[test]
fn skips_a_stylesheet_over_the_remaining_limit_and_keeps_a_later_smaller_one() {
    let mut texts = StylesheetTexts::new(384);
    texts.keep("styles/first.css", "a{color:red}");
    texts.keep(
        "styles/large.css",
        "article[data-kind='example'] > .notice:focus-visible { \
         background: linear-gradient(90deg, #569bd2, #ba4c21); \
         border-radius: 12px 8px 24px 13px; \
         box-shadow: 3px 6px 11px rgb(24 58 102 / 45%); \
         font-family: Georgia, serif; }",
    );
    texts.keep("styles/smaller.css", "b{margin:0}");

    assert_eq!(
        texts.text("styles/smaller.css").as_deref(),
        Some(b"b{margin:0}".as_slice())
    );
    assert_eq!(
        texts.text("styles/first.css").as_deref(),
        Some(b"a{color:red}".as_slice())
    );
    assert!(texts.get("styles/large.css").is_none());
    assert_eq!(texts.text("styles/large.css"), None);
}
