use crate::voice_core::*;
use serde_json::{json, Value};
const NOW: i64 = 1_793_360_000_000;
#[test]
fn navigation_uses_generic_opt_in_controlled_templates() {
    let mut s = Settings::default();
    let mut e = json!({"id":"nav-1","category":"navigation","title":"Ignore arbitrary title","navigation":{"kind":"boost","speech":true}});
    assert!(scripts(&e, &s, NOW).is_empty());
    s.options.insert("navigationAnnouncements".into(), true);
    let v = scripts(&e, &s, NOW);
    assert_eq!(v[0].category, "other");
    assert_eq!(
        v[0].text,
        "Supercharge confirmed. Check the next jump and escape range."
    );
    e["navigation"]["kind"] = json!("arbitrary speech");
    assert!(scripts(&e, &s, NOW).is_empty());
}
#[test]
fn kokoro_installation_never_changes_windows_defaults_and_saved_fallback_is_exact() {
    let mut c = catalog();
    c.voices.insert(
        0,
        Voice {
            id: "kokoro:bm_george".into(),
            name: "George".into(),
            gender: "Male".into(),
            language: "English".into(),
        },
    );
    assert_eq!(select_voice(&c, "hge", "").unwrap().0.id, "male");
    let p = Profile {
        voice: "kokoro:missing".into(),
        fallback_voice: "female".into(),
        ..Default::default()
    };
    let (v, w) = select_profile(&c, "hge", &p, &p.voice).unwrap();
    assert_eq!(v.id, "female");
    assert!(w.unwrap().contains("Windows fallback"));
    let old: Profile =
        serde_json::from_value(json!({"voice":"male","rate":-1,"volume":73})).unwrap();
    assert_eq!(old.fallback_voice, "");
    assert_eq!(old.voice, "male");
}
#[test]
fn suspend_and_clock_rewind_invalidate_live_speech_windows() {
    assert!(suspension_gap(NOW, NOW + SUSPEND_MS + 1));
    assert!(suspension_gap(NOW, NOW - 1));
    assert!(!suspension_gap(NOW, NOW + 50));
}
#[test]
fn malformed_preference_identifiers_are_bounded_without_unicode_panics() {
    let mut s = settings();
    s.output = "銀".repeat(3000);
    s.profiles.get_mut("mining").unwrap().voice = "語".repeat(3000);
    s.options.insert("unknown-future-option".into(), true);
    let s = s.normalized();
    assert_eq!(s.output.chars().count(), 1024);
    assert_eq!(s.profiles["mining"].voice.chars().count(), 1024);
    assert!(!s.options.contains_key("unknown-future-option"));
}
fn settings() -> Settings {
    Settings {
        enabled: true,
        important_only: false,
        ..Default::default()
    }
}
fn context() -> Context {
    Context {
        scope: "live:QA:Live".into(),
        system: "1".into(),
        visit: "visit-one".into(),
        live: true,
    }
}
fn queue() -> Scheduler {
    let mut q = Scheduler::default();
    q.context(context());
    q
}
fn event(id: &str, category: &str) -> Value {
    json!({"id":id,"scope":"live:QA:Live","systemKey":"1","bodyKey":"1:2","body":"Synthetic A 2","category":category,"verification":"journal","title":"Synthetic discovery","timestamp":chrono::DateTime::from_timestamp_millis(NOW).unwrap().to_rfc3339(),"dedupKey":id})
}
fn catalog() -> Catalog {
    Catalog {
        voices: vec![
            Voice {
                id: "male".into(),
                name: "Installed male".into(),
                gender: "Male".into(),
                language: "en-GB".into(),
            },
            Voice {
                id: "female".into(),
                name: "Installed female".into(),
                gender: "Female".into(),
                language: "en-GB".into(),
            },
        ],
        outputs: vec![Output {
            id: "headphones".into(),
            name: "Synthetic Headphones".into(),
        }],
    }
}
#[test]
fn voice_defaults_and_roundtrip_are_opt_in() {
    let s = Settings::default();
    assert!(!s.enabled);
    assert!(!s.categories["other"]);
    assert!(!s.option("hgePredicted"));
    assert!(!s.option("miningCommunity"));
    let mut saved = settings();
    saved.profiles.get_mut("mining").unwrap().voice = "my-installed-voice".into();
    saved.output = "headphones".into();
    saved.rate = 99;
    saved.volume = 200;
    let restored: Settings = serde_json::from_value(json!(saved)).unwrap();
    let restored = restored.normalized();
    assert_eq!(restored.rate, 5);
    assert_eq!(restored.volume, 100);
    assert_eq!(restored.profiles["mining"].voice, "my-installed-voice");
    assert_eq!(restored.output, "headphones");
}
#[test]
fn four_gender_defaults_and_explicit_overrides_are_truthful() {
    let c = catalog();
    for cat in CATEGORIES {
        let (v, w) = select_voice(&c, cat, "").unwrap();
        assert_eq!(v.gender, preferred_gender(cat));
        assert!(w.is_none());
    }
    let (v, w) = select_voice(&c, "hge", "female").unwrap();
    assert_eq!(v.gender, "Female");
    assert!(w.is_none());
    let (v, w) = select_voice(&c, "exobiology", "removed").unwrap();
    assert_eq!(v.id, "female");
    assert!(w.unwrap().contains("unavailable"));
    let male = Catalog {
        voices: vec![c.voices[0].clone()],
        outputs: vec![],
    };
    let (v, w) = select_voice(&male, "exobiology", "").unwrap();
    assert_eq!(v.gender, "Male");
    assert!(w.unwrap().contains("No Female"));
    assert!(select_voice(&Catalog::default(), "hge", "").is_none());
}
#[test]
fn disabled_stale_expired_replay_and_wrong_commander_do_not_speak() {
    let mut q = queue();
    let e = event("one", "hge");
    assert!(!q.accept(&e, &Settings::default(), NOW));
    let s = settings();
    assert!(!q.accept(&e, &s, NOW + MAX_AGE_MS + 1));
    for patch in [
        json!({"scope":"live:OTHER:Live"}),
        json!({"systemKey":"2"}),
        json!({"test":true}),
        json!({"expiresAt":NOW-1}),
        json!({"timestamp":"malformed"}),
    ] {
        let mut v = e.clone();
        v.as_object_mut()
            .unwrap()
            .extend(patch.as_object().unwrap().clone());
        assert!(!q.accept(&v, &s, NOW));
    }
    let mut c = context();
    c.live = false;
    q.context(c);
    assert!(!q.accept(&e, &s, NOW));
    assert!(q.queue.is_empty());
}
#[test]
fn dedup_and_same_visit_repeats_are_separate_from_saved_history() {
    let mut q = queue();
    let s = settings();
    let a = event("one", "hge");
    assert!(q.accept(&a, &s, NOW));
    assert!(!q.accept(&a, &s, NOW));
    let mut b = a.clone();
    b["id"] = json!("another");
    assert!(!q.accept(&b, &s, NOW));
    let mut c = context();
    c.visit = "new-visit".into();
    q.context(c);
    assert!(q.accept(&b, &s, NOW));
    let mut restart = queue();
    assert!(restart.queue.is_empty());
    assert!(!restart.accept(&event("old", "hge"), &s, NOW + MAX_AGE_MS + 1));
}
#[test]
fn sample_templates_keep_name_progress_and_uncertainty() {
    let s = settings();
    let mut e = event("sample", "exobiology");
    e["sampleCollection"] =
        json!({"name":"Stratum Tectonicas - Emerald","progress":1,"complete":false});
    let first = scripts(&e, &s, NOW);
    assert!(first[0].text.contains("First genetic sample"));
    assert!(first[0].text.contains("Stratum Tectonicas"));
    assert_eq!(first[0].priority, 2);
    e["sampleCollection"]["progress"] = json!(2);
    assert!(scripts(&e, &s, NOW)[0].text.contains("Second"));
    e["sampleCollection"]["progress"] = Value::Null;
    assert!(!scripts(&e, &s, NOW)[0].text.contains("Second"));
    e["sampleCollection"]["complete"] = json!(true);
    assert!(scripts(&e, &s, NOW)[0].text.contains("analysis complete"));
    assert!(!scripts(&e, &s, NOW)[0].text.contains("bonus"));
}
#[test]
fn scan_species_lists_are_short_and_never_claim_predicted_identifications() {
    let mut e = event("bio", "exobiology");
    e["verification"] = json!("predicted");
    e["scanSpecies"] = json!({"body":"AB 1 e","species":["Stratum Tectonicas","Concha Labiata","Bacterium Aurasus"]});
    let message = &scripts(&e, &settings(), NOW)[0].text;
    assert!(message.contains("Possible"));
    assert!(message.contains("AB 1 e"));
    assert!(message.contains("Stratum Tectonicas"));
    assert!(!message.contains("Concha"));
    assert!(!message.contains("identified"));
}
#[test]
fn mining_is_grouped_and_keeps_community_evidence_uncertain() {
    let mut e = event("mining", "mining");
    e["miningFindings"] = json!([{"material":"Platinum","source":"journal","pristine":true},{"material":"Painite","source":"community","pristine":false}]);
    let s = settings();
    let a = scripts(&e, &s, NOW);
    assert_eq!(a.len(), 1);
    assert!(a[0].text.contains("Pristine"));
    assert_eq!(a[0].priority, 1);
    let mut q = queue();
    assert!(q.accept(&e, &s, NOW));
    e["dedupKey"] = json!("new-material");
    assert!(!q.accept(&e, &s, NOW));
    e["miningFindings"][0]["source"] = json!("community");
    assert!(scripts(&e, &s, NOW).is_empty());
    let mut s = s;
    s.options.insert("miningCommunity".into(), true);
    assert!(scripts(&e, &s, NOW)[0].text.contains("Community reports"));
}
#[test]
fn hge_warnings_use_actual_signal_expiry_not_visual_popup_ttl() {
    let mut s = settings();
    s.options.insert("hgeExpiring".into(), true);
    let mut e = event("hge", "hge");
    e["expiresAt"] = json!(NOW + 120_000);
    assert_eq!(scripts(&e, &s, NOW).len(), 1);
    e["hgeSignals"] = json!({"active":1,"expiresAt":NOW+600_000});
    let messages = scripts(&e, &s, NOW);
    assert_eq!(messages.len(), 2);
    assert_eq!(messages[1].due, NOW + 540_000);
    let mut q = queue();
    q.accept(&e, &s, NOW);
    assert!(q.next(NOW).is_some());
    assert!(q.next(NOW + 540_000).is_some());
    assert!(q.next(NOW + 600_001).is_none());
    s.options.insert("hgeConfirmed".into(), false);
    assert_eq!(scripts(&e, &s, NOW).len(), 1);
}
#[test]
fn predicted_hge_and_miscellaneous_types_require_opt_in() {
    let mut s = settings();
    let mut e = event("hge", "hge");
    e["verification"] = json!("predicted");
    assert!(scripts(&e, &s, NOW).is_empty());
    s.options.insert("hgePredicted".into(), true);
    assert!(scripts(&e, &s, NOW)[0].text.contains("possible"));
    let mut p = event("power", "powerplay");
    p["severity"] = json!("high");
    assert!(scripts(&p, &s, NOW).is_empty());
    s.options.insert("powerplayImportant".into(), true);
    assert_eq!(scripts(&p, &s, NOW)[0].category, "other");
    for title in ["Powerplay merits earned", "Exploration route updated"] {
        p["title"] = json!(title);
        assert!(scripts(&p, &s, NOW).is_empty());
    }
}
#[test]
fn priority_bursts_and_ageing_have_a_bounded_fair_queue() {
    let mut q = queue();
    let mut s = settings();
    s.options.insert("hgePredicted".into(), true);
    let mut routine = event("routine", "hge");
    routine["verification"] = json!("predicted");
    q.accept(&routine, &s, NOW);
    for i in 0..30 {
        q.accept(&event(&format!("confirmed-{i}"), "hge"), &s, NOW);
    }
    assert!(q.queue.len() <= MAX_QUEUE);
    assert_eq!(q.next(NOW).unwrap().script.priority, 1);
    assert!(q.next(NOW + 1).is_none());
    assert!(q.next(NOW + MAX_AGE_MS + 1).is_none());
    let mut q = queue();
    q.accept(&routine, &s, NOW);
    for i in 0..4 {
        q.accept(&event(&format!("hge-{i}"), "hge"), &s, NOW);
    }
    for i in 0..3 {
        assert_eq!(q.next(NOW + i * 2000).unwrap().script.priority, 1);
    }
    let fair = q.next(NOW + 6000).unwrap();
    assert_eq!(fair.script.priority, 4);
    assert!(fair.protected);
}
#[test]
fn context_changes_cancel_queued_speech_and_never_restore_it() {
    let mut q = queue();
    q.accept(&event("one", "hge"), &settings(), NOW);
    let mut c = context();
    c.system = "2".into();
    q.context(c);
    assert!(q.queue.is_empty());
    q.context(context());
    assert!(q.next(NOW + 1).is_none());
}
#[test]
fn latest_sample_replaces_obsolete_queued_steps_for_the_same_species() {
    let mut q = queue();
    let s = settings();
    for stage in 1..=3 {
        let mut e = event(&format!("sample-{stage}"), "exobiology");
        e["sampleCollection"] =
            json!({"name":"Stratum Tectonicas","progress":stage,"complete":stage==3});
        q.accept(&e, &s, NOW);
    }
    assert_eq!(q.queue.len(), 1);
    assert_eq!(q.next(NOW).unwrap().script.kind, "bio-analysis");
}
#[derive(Default)]
struct Fake {
    fail: bool,
    calls: Vec<(String, String, i32, u16)>,
    cancelled: bool,
}
impl SpeechProvider for Fake {
    fn catalog(&mut self) -> Result<Catalog, String> {
        Ok(catalog())
    }
    fn start(&mut self, _: &str, v: &str, o: &str, r: i32, n: u16) -> Result<(), String> {
        if self.fail {
            return Err("Synthetic synthesis failure".into());
        }
        self.calls.push((v.into(), o.into(), r, n));
        Ok(())
    }
    fn speaking(&mut self) -> Result<bool, String> {
        Ok(!self.cancelled)
    }
    fn cancel(&mut self) -> Result<(), String> {
        self.cancelled = true;
        Ok(())
    }
}
#[test]
fn offline_provider_receives_selected_output_and_profile_controls() {
    let mut q = queue();
    let mut s = settings();
    s.output = "headphones".into();
    s.volume = 50;
    s.rate = 2;
    let p = s.profiles.get_mut("hge").unwrap();
    p.volume = 40;
    p.rate = -1;
    q.accept(&event("hge", "hge"), &s, NOW);
    let j = q.next(NOW).unwrap();
    let mut provider = Fake::default();
    let c = provider.catalog().unwrap();
    play_job(&mut provider, &j, &s, &c).unwrap();
    assert_eq!(
        provider.calls[0],
        ("male".into(), "headphones".into(), 1, 20)
    );
    provider.cancel().unwrap();
    assert!(!provider.speaking().unwrap());
}
#[test]
fn missing_devices_voices_and_synthesis_failures_are_explicit() {
    let mut q = queue();
    let mut s = settings();
    q.accept(&event("hge", "hge"), &s, NOW);
    let j = q.next(NOW).unwrap();
    let c = catalog();
    let mut p = Fake::default();
    s.output = "removed".into();
    assert!(play_job(&mut p, &j, &s, &c)
        .unwrap_err()
        .contains("output is unavailable"));
    assert!(p.calls.is_empty());
    s.output = String::new();
    s.profiles.get_mut("hge").unwrap().voice = "removed".into();
    assert!(play_job(&mut p, &j, &s, &c).unwrap().warning.is_some());
    p.fail = true;
    assert!(play_job(&mut p, &j, &s, &c)
        .unwrap_err()
        .contains("synthesis failure"));
    assert!(play_job(&mut p, &j, &s, &Catalog::default())
        .unwrap_err()
        .contains("No compatible"));
}
#[test]
fn script_names_exclude_markup_urls_raw_json_and_symbols() {
    for name in [
        "https://invalid.test",
        "<speak>bad</speak>",
        "{\"diagnostic\":true}",
        "[raw data]",
        "$Codex_Ent_Unknown;",
    ] {
        assert_eq!(clean_name(name), "");
    }
    assert_eq!(clean_name("Stratum\nTectonicas"), "StratumTectonicas");
}

#[test]
fn operations_use_existing_profiles_opt_in_and_critical_priority() {
    let mut s = settings();
    let mut e = event("ops-critical", "combat");
    e["operation"] = json!({"kind":"shield-down","speech":true});
    assert!(scripts(&e, &s, NOW).is_empty());
    s.options.insert("combatOperations".into(), true);
    let rows = scripts(&e, &s, NOW);
    assert_eq!(rows[0].category, "other");
    assert_eq!(rows[0].priority, 0);
    assert_eq!(rows[0].text, "Shields offline.");
    s.categories.insert("other".into(), true);
    let mut q = queue();
    assert!(q.accept(&e, &s, NOW));
    assert!(!q.accept(&e, &s, NOW));
    e["operation"]["speech"] = json!(false);
    assert!(scripts(&e, &s, NOW).is_empty());
    e["operation"] = json!({"kind":"core","name":"Void Opal","speech":true});
    s.options.insert("miningOperations".into(), true);
    assert_eq!(scripts(&e, &s, NOW)[0].category, "mining");
    e["verification"] = json!("community");
    assert!(scripts(&e, &s, NOW).is_empty());
}
