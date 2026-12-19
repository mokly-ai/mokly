//! Track the markup parents that remain known across template branches and captures.

use std::iter::Peekable;
use std::mem;
use std::vec::IntoIter;

enum Boundary {
    Choice,
    Arm { last: bool },
    EndChoice,
    Capture,
    EndCapture,
}

impl Boundary {
    fn statement(header: &str) -> Option<Self> {
        let header =
            header.trim_start_matches(|c: char| c.is_ascii_whitespace() || c == '-' || c == '+');
        let end = header.find(|c: char| !c.is_ascii_alphanumeric() && c != '_');
        let (name, rest) = header.split_at(end.unwrap_or(header.len()));
        let target = rest.split_once('|').map_or(rest, |(target, _)| target);
        match name {
            "if" | "for" => Some(Self::Choice),
            "elif" => Some(Self::Arm { last: false }),
            "else" => Some(Self::Arm { last: true }),
            "endif" | "endfor" => Some(Self::EndChoice),
            "set" if !target.contains('=') => Some(Self::Capture),
            "macro" | "call" | "filter" => Some(Self::Capture),
            "endset" | "endmacro" | "endcall" | "endfilter" => Some(Self::EndCapture),
            _ => None,
        }
    }
}

/// Read statement boundaries from the lexer's markup view. Print tags have
/// inert fill bytes, and raw markup retains its authored delimiters.
fn boundaries(source: &str, markup: &str) -> Vec<(usize, Boundary)> {
    let mut events = Vec::new();
    let mut cursor = 0;
    while let Some(next) = source[cursor..].find('{') {
        let start = cursor + next;
        cursor = start + 1;
        if markup.as_bytes().get(start..start + 2) != Some(b"  ") {
            continue;
        }
        let tag = &source[cursor..];
        if let Some(comment) = tag.strip_prefix('#') {
            let Some(end) = comment.find("#}") else { break };
            cursor += end + 3;
        } else if let Some(statement) = tag.strip_prefix('%') {
            let Some(end) = statement_end(statement) else {
                break;
            };
            if let Some(event) = Boundary::statement(&statement[..end]) {
                events.push((start, event));
            }
            cursor += end + 3;
        }
    }
    events
}

fn statement_end(statement: &str) -> Option<usize> {
    let mut quote = None;
    let mut bytes = statement.bytes().enumerate();
    while let Some((offset, byte)) = bytes.next() {
        match quote {
            Some(end) if byte == end => quote = None,
            Some(_) if byte == b'\\' => {
                bytes.next();
            }
            None if matches!(byte, b'\'' | b'"') => quote = Some(byte),
            None if byte == b'%' && statement.as_bytes().get(offset + 1) == Some(&b'}') => {
                return Some(offset);
            }
            _ => {}
        }
    }
    None
}

#[derive(Default)]
struct Arms {
    incoming: Vec<String>,
    shared: Option<Vec<String>>,
    differs: bool,
    has_else: bool,
}

impl Arms {
    fn join(&mut self, mut arm: Vec<String>) {
        if let Some(shared) = &self.shared {
            let common = arm.iter().zip(shared).take_while(|(a, b)| a == b).count();
            self.differs |= common != arm.len() || common != shared.len();
            arm.truncate(common);
        }
        self.shared = Some(arm);
    }
}

enum Block {
    Choice(Arms),
    Capture(Vec<String>),
}

/// Keep the parent candidates for the template blocks that affect markup placement.
pub(crate) struct ParentBranches {
    boundaries: Peekable<IntoIter<(usize, Boundary)>>,
    blocks: Vec<Block>,
}

impl ParentBranches {
    /// Find the block boundaries that the HTML checker will pass in source order.
    pub(crate) fn new(source: &str, markup: &str) -> Self {
        Self {
            boundaries: boundaries(source, markup).into_iter().peekable(),
            blocks: Vec::new(),
        }
    }

    /// Whether another boundary occurs at or before this offset.
    pub(crate) fn pending_through(&mut self, offset: usize) -> bool {
        matches!(self.boundaries.peek(), Some((start, _)) if *start <= offset)
    }

    /// Apply the boundaries before the next markup and report whether an arm or block changed.
    pub(crate) fn advance(&mut self, offset: usize, parents: &mut Vec<String>) -> bool {
        let changed = self.pending_through(offset);
        while let Some((_, boundary)) = self.boundaries.next_if(|(start, _)| *start <= offset) {
            match (boundary, self.blocks.last_mut()) {
                (Boundary::Choice, _) => self.blocks.push(Block::Choice(Arms {
                    incoming: parents.clone(),
                    ..Arms::default()
                })),
                (Boundary::Arm { last }, Some(Block::Choice(arms))) => {
                    let finished = mem::replace(parents, arms.incoming.clone());
                    arms.join(finished);
                    arms.has_else = last;
                }
                (Boundary::EndChoice, Some(Block::Choice(arms))) => {
                    if !arms.has_else {
                        let empty_arm = mem::take(&mut arms.incoming);
                        arms.join(empty_arm);
                    }
                    arms.join(mem::take(parents));
                    *parents = arms.shared.take().unwrap_or_default();
                    if arms.differs {
                        parents.push(String::new());
                    }
                    self.blocks.pop();
                }
                (Boundary::Capture, _) => {
                    let outside = mem::replace(parents, vec![String::new()]);
                    self.blocks.push(Block::Capture(outside));
                }
                (Boundary::EndCapture, Some(Block::Capture(outside))) => {
                    *parents = mem::take(outside);
                    self.blocks.pop();
                }
                _ => {}
            }
        }
        changed
    }
}
