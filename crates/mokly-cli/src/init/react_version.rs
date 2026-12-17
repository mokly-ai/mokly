//! Detect declared npm ranges whose minimum is React 19 or newer.

use node_semver::{Range, Version};

pub(super) fn supports_react(declared: &str) -> bool {
    let supported = Version::from((19, 0, 0));
    let mut found = false;
    for alternative in declared.split("||") {
        let Some(range) = normalize(alternative) else {
            return false;
        };
        let Ok(range) = Range::parse(range) else {
            continue;
        };
        // node-semver keeps incompatible bounds as separate sets. Each npm
        // alternative is one intersection, so that alternative is empty.
        if range.to_string().contains("||") {
            continue;
        }
        if let Some(minimum) = range
            .min_version()
            .filter(|version| range.satisfies(version))
        {
            if minimum < supported {
                return false;
            }
            found = true;
        }
    }
    found
}

fn normalize(alternative: &str) -> Option<String> {
    let words: Vec<_> = alternative.split_whitespace().collect();
    if let [low, "-", high] = words.as_slice() {
        Range::parse(low).ok()?;
        Range::parse(high).ok()?;
        if matches!(*high, "*" | "x" | "X") {
            return Some(format!(">={low}"));
        }
        return Some(words.join(" "));
    }
    let mut tokens = words.into_iter();
    let mut normalized = Vec::new();
    while let Some(token) = tokens.next() {
        let token = if matches!(token, "<" | ">" | "<=" | ">=" | "=" | "^" | "~" | "~>") {
            format!("{token}{}", tokens.next()?)
        } else {
            token.to_owned()
        };
        let token = inclusive_upper(&token).unwrap_or(token);
        // A malformed comparator must not disappear from an otherwise
        // usable range when node-semver applies its loose parsing rules.
        Range::parse(&token).ok()?;
        normalized.push(token);
    }
    (!normalized.is_empty()).then(|| normalized.join(" "))
}

/// npm includes the full last major or minor for `<=` with a partial version.
fn inclusive_upper(token: &str) -> Option<String> {
    let raw = token.strip_prefix("<=")?.trim_start_matches('v');
    let mut fields = raw.split('.');
    let major = fields.next()?;
    let minor = fields.next();
    let patch = fields.next();
    if fields.next().is_some() {
        return None;
    }
    let wildcard = |field| matches!(field, None | Some("x" | "X" | "*"));
    if wildcard(Some(major)) {
        return Some("*".to_owned());
    }
    let major = major.parse::<u64>().ok()?;
    if wildcard(minor) {
        return Some(format!("<{}", major.checked_add(1)?));
    }
    if wildcard(patch) {
        let minor = minor?.parse::<u64>().ok()?;
        return Some(format!("<{major}.{}", minor.checked_add(1)?));
    }
    None
}
