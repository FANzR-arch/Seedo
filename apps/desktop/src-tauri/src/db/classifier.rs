/*
[INPUT]  : category_rules (exact app/domain mapping), task_rules (keyword/app/domain/url rules)
[OUTPUT] : Classifier that maps one event to a category id
[POS]    : Db module - the single classification engine used by stats, details,
           AI data and export so every view reports the same category.
[DECISION]: Precedence = user exact rule > task_rules (priority DESC, id DESC)
            > default exact rule > "Unclassified". Offline is always "Offline".
            Rules are loaded once per query, matching is done in Rust.
*/
use super::*;
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone)]
enum RuleKind {
    App(Vec<String>),
    Keyword(Vec<String>),
    Domain(Vec<String>),
    UrlPattern(Vec<String>),
}

#[derive(Debug, Clone)]
struct TaskRule {
    kind: RuleKind,
    category_id: String,
}

#[derive(Debug, Default, Clone)]
pub(crate) struct Classifier {
    user_exact: HashMap<String, String>,
    default_exact: HashMap<String, String>,
    task_rules: Vec<TaskRule>,
}

fn strip_exe(value: &str) -> &str {
    let len = value.len();
    // The possible suffix offset can fall inside a Chinese character or emoji.
    if len > 4 && value.get(len - 4..).is_some_and(|suffix| suffix.eq_ignore_ascii_case(".exe")) {
        &value[..len - 4]
    } else {
        value
    }
}

fn split_patterns(pattern: &str, strip: bool) -> Vec<String> {
    pattern
        .split(|c| c == ',' || c == '，' || c == ';' || c == '\n')
        .map(|part| part.trim())
        .filter(|part| !part.is_empty())
        .map(|part| {
            let part = if strip { strip_exe(part) } else { part };
            part.to_lowercase()
        })
        .filter(|part| !part.is_empty())
        .collect()
}

/// `*` wildcard match (case already folded). Without `*` it is a substring match.
fn wildcard_contains(haystack: &str, pattern: &str) -> bool {
    if !pattern.contains('*') {
        return haystack.contains(pattern);
    }
    let parts: Vec<&str> = pattern.split('*').filter(|p| !p.is_empty()).collect();
    let mut cursor = 0usize;
    for part in parts {
        match haystack[cursor..].find(part) {
            Some(found) => cursor += found + part.len(),
            None => return false,
        }
    }
    true
}

fn host_of(url: &str) -> Option<String> {
    url::Url::parse(url)
        .ok()
        .and_then(|parsed| parsed.host_str().map(|h| h.to_lowercase()))
}

fn domain_matches(host: &str, pattern: &str) -> bool {
    let host = host.trim_start_matches("www.");
    let pattern = pattern.trim_start_matches("www.");
    host == pattern || host.ends_with(&format!(".{}", pattern))
}

impl Classifier {
    pub(crate) fn load(conn: &Connection) -> Result<Self> {
        let mut classifier = Classifier::default();
        let mut existing: HashSet<String> = HashSet::new();
        {
            let mut stmt = conn.prepare("SELECT id FROM categories")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            for id in rows.flatten() {
                existing.insert(id);
            }
        }

        {
            let mut stmt = conn.prepare(
                "SELECT app_or_domain, category_id, COALESCE(is_user_defined, 1) FROM category_rules",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, i64>(2)?,
                ))
            })?;
            for (app, category, user_defined) in rows.flatten() {
                if !existing.contains(&category) {
                    continue;
                }
                let key = app.trim().to_lowercase();
                if user_defined != 0 {
                    classifier.user_exact.insert(key, category);
                } else {
                    classifier.default_exact.insert(key, category);
                }
            }
        }

        {
            let mut stmt = conn.prepare(
                "SELECT rule_type, pattern, category_id FROM task_rules
                 WHERE category_id IS NOT NULL
                 ORDER BY priority DESC, id DESC",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })?;
            for (rule_type, pattern, category_id) in rows.flatten() {
                if !existing.contains(&category_id) {
                    continue;
                }
                let kind = match rule_type.as_str() {
                    "app" | "process_name" => RuleKind::App(split_patterns(&pattern, true)),
                    "domain" => RuleKind::Domain(split_patterns(&pattern, false)),
                    "url_pattern" => RuleKind::UrlPattern(split_patterns(&pattern, false)),
                    _ => RuleKind::Keyword(split_patterns(&pattern, true)),
                };
                classifier.task_rules.push(TaskRule { kind, category_id });
            }
        }

        Ok(classifier)
    }

    fn match_task_rule(&self, source: &str, app_or_domain: &str, url: Option<&str>) -> Option<&str> {
        let app_lower = app_or_domain.trim().to_lowercase();
        let app_base = strip_exe(&app_lower).to_string();
        let url_lower = url.map(|u| u.to_lowercase());
        let host = url.and_then(host_of).or_else(|| {
            if source == "web" {
                Some(app_lower.clone())
            } else {
                None
            }
        });

        for rule in &self.task_rules {
            let hit = match &rule.kind {
                RuleKind::App(patterns) => patterns.iter().any(|p| *p == app_base),
                RuleKind::Keyword(patterns) => patterns.iter().any(|p| app_lower.contains(p.as_str())),
                RuleKind::Domain(patterns) => {
                    let mut hit = false;
                    if let Some(host) = host.as_deref() {
                        hit = patterns.iter().any(|p| domain_matches(host, p));
                    }
                    if !hit && source == "web" {
                        hit = patterns.iter().any(|p| domain_matches(&app_lower, p));
                    }
                    hit
                }
                RuleKind::UrlPattern(patterns) => match url_lower.as_deref() {
                    Some(u) => patterns.iter().any(|p| wildcard_contains(u, p)),
                    None => false,
                },
            };
            if hit {
                return Some(rule.category_id.as_str());
            }
        }
        None
    }

    /// Category id for an event, or None when nothing matched ("Unclassified").
    pub(crate) fn classify(&self, source: &str, app_or_domain: &str, url: Option<&str>) -> Option<String> {
        if source == "offline" {
            return Some("Offline".to_string());
        }
        let key = app_or_domain.trim().to_lowercase();
        if let Some(category) = self.user_exact.get(&key) {
            return Some(category.clone());
        }
        if let Some(category) = self.match_task_rule(source, app_or_domain, url) {
            return Some(category.to_string());
        }
        self.default_exact.get(&key).cloned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn classifier_with(rules: Vec<(&str, &str, &str)>) -> Classifier {
        let mut classifier = Classifier::default();
        for (rule_type, pattern, category) in rules {
            let kind = match rule_type {
                "app" => RuleKind::App(split_patterns(pattern, true)),
                "domain" => RuleKind::Domain(split_patterns(pattern, false)),
                "url_pattern" => RuleKind::UrlPattern(split_patterns(pattern, false)),
                _ => RuleKind::Keyword(split_patterns(pattern, true)),
            };
            classifier.task_rules.push(TaskRule {
                kind,
                category_id: category.to_string(),
            });
        }
        classifier
    }

    #[test]
    fn unicode_names_and_patterns_do_not_panic() {
        for name in ["微信", "飞书", "测试应用", "a😀", "é应用", "", ".exe"] {
            assert_eq!(strip_exe(name), name);
            let classifier = classifier_with(vec![("app", name, "Work")]);
            let expected = if name.is_empty() { None } else { Some("Work") };
            assert_eq!(classifier.classify("desktop", name, None).as_deref(), expected);
        }
        for name in ["微信.exe", "飞书.EXE", "😀.ExE", "Code.exe"] {
            let base = &name[..name.len() - 4];
            assert_eq!(strip_exe(name), base);
            let classifier = classifier_with(vec![("app", name, "Work")]);
            assert_eq!(classifier.classify("desktop", base, None).as_deref(), Some("Work"));
        }
        let classifier = classifier_with(vec![("keyword", "测试应用，微信", "Work")]);
        assert_eq!(classifier.classify("desktop", "微信", None).as_deref(), Some("Work"));
        assert_eq!(classifier.classify("web", "中文域名", None), None);
    }

    #[test]
    fn keyword_app_domain_and_url_rules_match() {
        let c = classifier_with(vec![
            ("keyword", "Code.exe, Spotify", "Work"),
            ("app", "Cursor.exe", "Dev"),
            ("domain", "github.com", "Dev"),
            ("url_pattern", "youtube.com/*watch", "Fun"),
        ]);
        assert_eq!(c.classify("desktop", "Code", None).as_deref(), Some("Work"));
        assert_eq!(c.classify("desktop", "spotify.exe", None).as_deref(), Some("Work"));
        assert_eq!(c.classify("desktop", "CURSOR", None).as_deref(), Some("Dev"));
        assert_eq!(c.classify("web", "gist.github.com", None).as_deref(), Some("Dev"));
        assert_eq!(
            c.classify("web", "www.youtube.com", Some("https://www.youtube.com/watch?v=1")).as_deref(),
            Some("Fun")
        );
        assert_eq!(c.classify("desktop", "Notepad", None), None);
        assert_eq!(c.classify("offline", "rest", None).as_deref(), Some("Offline"));
    }

    #[test]
    fn user_exact_beats_task_rules_which_beat_defaults() {
        let mut c = classifier_with(vec![("keyword", "code", "Work")]);
        c.default_exact.insert("code".into(), "Default".into());
        assert_eq!(c.classify("desktop", "Code", None).as_deref(), Some("Work"));
        c.user_exact.insert("code".into(), "Mine".into());
        assert_eq!(c.classify("desktop", "Code", None).as_deref(), Some("Mine"));
        assert_eq!(c.classify("desktop", "Other", None), None);
    }
}
