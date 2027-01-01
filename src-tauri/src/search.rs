//! In-app "quick results" search, executed from Rust.
//!
//! Google's results page is a JavaScript app and refuses to be embedded, so
//! when the native webview cannot render it SeeBrowser falls back to the plain
//! HTML endpoints of open-source-friendly engines — **DuckDuckGo HTML**,
//! **DuckDuckGo Lite** and **Mojeek** — parsed here and rendered by our own UI.
//!
//! Doing the request in Rust means no CORS/CSP negotiation, a hard timeout, and
//! a real desktop user agent. Every parser is defensive: a page we cannot parse
//! yields fewer hits, never an error.

use std::time::Duration;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Hit {
    pub title: String,
    pub url: String,
    #[serde(default)]
    pub snippet: String,
    pub source: String,
}

const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 \
(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(9))
        .connect_timeout(Duration::from_secs(5))
        .user_agent(UA)
        .build()
        .map_err(|e| format!("http client: {e}"))
}

/* ------------------------------ decoding ------------------------------ */

/// Decode the handful of HTML entities that show up in result titles.
fn decode_entities(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let bytes = input.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'&' {
            let rest = &input[i..];
            if let Some(end) = rest.char_indices().take(12).find(|(_, c)| *c == ';').map(|(pos, _)| pos) {
                let entity = &rest[1..end];
                let replacement = match entity {
                    "amp" => Some('&'),
                    "lt" => Some('<'),
                    "gt" => Some('>'),
                    "quot" => Some('"'),
                    "apos" | "#39" | "#x27" => Some('\''),
                    "nbsp" => Some(' '),
                    _ => {
                        if let Some(hex) = entity.strip_prefix("#x").or_else(|| entity.strip_prefix("#X")) {
                            u32::from_str_radix(hex, 16).ok().and_then(char::from_u32)
                        } else if let Some(dec) = entity.strip_prefix('#') {
                            dec.parse::<u32>().ok().and_then(char::from_u32)
                        } else {
                            None
                        }
                    }
                };
                if let Some(ch) = replacement {
                    out.push(ch);
                    i += end + 1;
                    continue;
                }
            }
        }
        // copy one UTF-8 character
        let ch = input[i..].chars().next().unwrap_or('?');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn hex_val(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn decode_pct(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        out.push(if bytes[i] == b'+' { b' ' } else { bytes[i] });
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn clean(input: &str) -> String {
    let no_tags = strip_tags(input);
    decode_entities(&no_tags)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn strip_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut depth = 0usize;
    for ch in input.chars() {
        match ch {
            '<' => depth += 1,
            '>' => depth = depth.saturating_sub(1),
            c if depth == 0 => out.push(c),
            _ => {}
        }
    }
    out
}

/* ------------------------------- parsing ------------------------------- */

struct Anchor {
    attrs: String,
    text: String,
}

fn anchors(html: &str) -> Vec<Anchor> {
    let mut out = Vec::new();
    let mut rest = html;
    while let Some(pos) = rest.find("<a ") {
        let chunk = &rest[pos + 3..];
        let Some(close) = chunk.find('>') else { break };
        let attrs = chunk[..close].to_string();
        let after = &chunk[close + 1..];
        let text_end = after.find("</a>").unwrap_or(after.len().min(400));
        out.push(Anchor { attrs, text: after[..text_end].to_string() });
        rest = &after[text_end..];
    }
    out
}

fn attr_value(attrs: &str, name: &str) -> Option<String> {
    for quote in ['"', '\''] {
        let needle = format!("{name}={quote}");
        if let Some(pos) = attrs.find(&needle) {
            let rest = &attrs[pos + needle.len()..];
            if let Some(end) = rest.find(quote) {
                return Some(rest[..end].to_string());
            }
        }
    }
    None
}

/// DuckDuckGo wraps every hit in `//duckduckgo.com/l/?uddg=<encoded>`.
fn unwrap_ddg(href: &str) -> Option<String> {
    if let Some(pos) = href.find("uddg=") {
        let encoded = &href[pos + 5..];
        let end = encoded.find('&').unwrap_or(encoded.len());
        return Some(decode_pct(&encoded[..end]));
    }
    None
}

fn external(href: &str) -> Option<String> {
    if let Some(url) = unwrap_ddg(href) {
        return url.starts_with("http").then_some(url);
    }
    let href = href.trim();
    let href = href.strip_prefix("//").map(|h| format!("https://{h}")).unwrap_or_else(|| href.to_string());
    if href.starts_with("http://") || href.starts_with("https://") {
        Some(href)
    } else {
        None
    }
}

fn is_noise(url: &str) -> bool {
    let low = url.to_ascii_lowercase();
    [
        "duckduckgo.com/y.js",
        "duckduckgo.com/settings",
        "duckduckgo.com/params",
        "duckduckgo.com/html",
        "mojeek.com/search",
        "mojeek.com/about",
        "mojeek.com/preferences",
        "ad_domain=",
        "javascript:",
    ]
    .iter()
    .any(|bad| low.contains(bad))
}

/// Generic extractor: works on DuckDuckGo HTML, DuckDuckGo Lite and Mojeek.
fn parse_generic(html: &str, source: &str, own_host: &str) -> Vec<Hit> {
    let texts: Vec<String> = html
        .split("result__snippet")
        .skip(1)
        .map(|chunk| {
            let start = chunk.find('>').map(|p| p + 1).unwrap_or(0);
            let end = chunk.find("</a>").unwrap_or(chunk.len().min(600));
            clean(&chunk[start..end.max(start)])
        })
        .filter(|s| !s.is_empty())
        .collect();

    let mut hits: Vec<Hit> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    for a in anchors(html) {
        let Some(href) = attr_value(&a.attrs, "href") else { continue };
        let Some(url) = external(&href) else { continue };
        if url.contains(own_host) && !url.contains("uddg=") {
            continue;
        }
        if is_noise(&url) {
            continue;
        }
        let title = clean(&a.text);
        if title.len() < 3 || title.len() > 220 {
            continue;
        }
        if seen.iter().any(|u| u == &url) {
            continue;
        }
        seen.push(url.clone());
        let snippet = texts.get(hits.len()).cloned().unwrap_or_default();
        hits.push(Hit { title, url, snippet, source: source.to_string() });
        if hits.len() >= 20 {
            break;
        }
    }
    hits
}

/* ------------------------------- engines ------------------------------- */

async fn fetch(client: &reqwest::Client, url: &str) -> Result<String, String> {
    let res = client
        .get(url)
        .header("Accept", "text/html,application/xhtml+xml")
        .header("Accept-Language", "en-US,en;q=0.9,fa;q=0.8")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("HTTP {}", res.status().as_u16()));
    }
    res.text().await.map_err(|e| e.to_string())
}

async fn duckduckgo(client: &reqwest::Client, query: &str, lang: &str) -> Result<Vec<Hit>, String> {
    let q = encode(query);
    let url = format!("https://html.duckduckgo.com/html/?q={q}&kl={lang}");
    let html = fetch(client, &url).await?;
    let hits = parse_generic(&html, "DuckDuckGo", "duckduckgo.com");
    if hits.is_empty() {
        // Lite has different markup but the same generic shape.
        let lite = fetch(client, &format!("https://lite.duckduckgo.com/lite/?q={q}&kl={lang}")).await?;
        return Ok(parse_generic(&lite, "DuckDuckGo", "duckduckgo.com"));
    }
    Ok(hits)
}

async fn mojeek(client: &reqwest::Client, query: &str) -> Result<Vec<Hit>, String> {
    let url = format!("https://www.mojeek.com/search?q={}", encode(query));
    let html = fetch(client, &url).await?;
    Ok(parse_generic(&html, "Mojeek", "mojeek.com"))
}

fn encode(input: &str) -> String {
    let mut out = String::new();
    for byte in input.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(*byte as char),
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

/// Ordered list of engines: the caller's preference first, then fallbacks.
fn order(engine: Option<&str>) -> Vec<&'static str> {
    let preferred = match engine.unwrap_or("").to_ascii_lowercase().as_str() {
        "mojeek" => "mojeek",
        "duckduckgo" | "ddg" => "duckduckgo",
        _ => "duckduckgo",
    };
    if preferred == "mojeek" {
        vec!["mojeek", "duckduckgo"]
    } else {
        vec!["duckduckgo", "mojeek"]
    }
}

#[tauri::command]
pub async fn quick_search(query: String, engine: Option<String>, lang: Option<String>) -> Result<Vec<Hit>, String> {
    let query = query.trim().to_string();
    if query.is_empty() {
        return Ok(Vec::new());
    }
    let client = client()?;
    let lang = match lang.as_deref() {
        Some("fa") => "ir-fa",
        _ => "us-en",
    };
    let mut errors: Vec<String> = Vec::new();
    for name in order(engine.as_deref()) {
        let attempt = match name {
            "mojeek" => mojeek(&client, &query).await,
            _ => duckduckgo(&client, &query, lang).await,
        };
        match attempt {
            Ok(hits) if !hits.is_empty() => return Ok(hits),
            Ok(_) => errors.push(format!("{name}: no results")),
            Err(e) => errors.push(format!("{name}: {e}")),
        }
    }
    Err(errors.join(" · "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unwraps_duckduckgo_redirects() {
        let href = "//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1&rut=abc";
        assert_eq!(external(href).as_deref(), Some("https://example.com/a?b=1"));
    }

    #[test]
    fn parses_a_result_page() {
        let html = r##"<div class="result"><a rel="nofollow" class="result__a"
            href="//duckduckgo.com/l/?uddg=https%3A%2F%2Frust-lang.org%2F">Rust &amp; friends</a>
            <a class="result__snippet" href="#">A <b>language</b> empowering everyone.</a></div>"##;
        let hits = parse_generic(html, "DuckDuckGo", "duckduckgo.com");
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].title, "Rust & friends");
        assert_eq!(hits[0].url, "https://rust-lang.org/");
        assert_eq!(hits[0].snippet, "A language empowering everyone.");
    }
}
