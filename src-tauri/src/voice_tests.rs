use crate::voice_core::*;
use crate::voice_library::{DEFAULT_MALE_RATE, DEFAULT_MALE_VOICE};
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
        v[0].text.english(),
        "Supercharge confirmed. Check the next jump and escape range."
    );
    e["navigation"]["kind"] = json!("arbitrary speech");
    assert!(scripts(&e, &s, NOW).is_empty());
}
#[test]
fn automatic_selection_prefers_windows_voices_over_other_supertonic_voices_and_saved_fallback_is_exact(
) {
    let george = Voice {
        id: "supertonic:GEORGE".into(),
        name: "George".into(),
        gender: "Male".into(),
        language: "Multilingual".into(),
    };
    let nova = Voice {
        id: "supertonic:NOVA".into(),
        gender: "Female".into(),
        ..george.clone()
    };
    let mut c = catalog();
    c.voices.insert(0, george.clone());
    assert_eq!(select_voice(&c, "hge", "").unwrap().0.id, "male");
    let linux = Catalog {
        voices: vec![nova, george],
        outputs: vec![],
    };
    assert_eq!(
        select_voice(&linux, "hge", "").unwrap().0.id,
        "supertonic:GEORGE",
        "with only Supertonic voices, the default is one of the category's gender"
    );
    let p = Profile {
        voice: "supertonic:missing".into(),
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
    assert!(first[0].text.english().contains("First genetic sample"));
    assert!(first[0].text.english().contains("Stratum Tectonicas"));
    assert_eq!(first[0].priority, 2);
    e["sampleCollection"]["progress"] = json!(2);
    assert!(scripts(&e, &s, NOW)[0].text.english().contains("Second"));
    e["sampleCollection"]["progress"] = Value::Null;
    assert!(!scripts(&e, &s, NOW)[0].text.english().contains("Second"));
    e["sampleCollection"]["complete"] = json!(true);
    assert!(scripts(&e, &s, NOW)[0]
        .text
        .english()
        .contains("analysis complete"));
    assert!(!scripts(&e, &s, NOW)[0].text.english().contains("bonus"));
}
#[test]
fn scan_species_lists_are_short_and_never_claim_predicted_identifications() {
    let mut e = event("bio", "exobiology");
    e["verification"] = json!("predicted");
    e["scanSpecies"] = json!({"body":"AB 1 e","species":["Stratum Tectonicas","Concha Labiata","Bacterium Aurasus"]});
    let message = &scripts(&e, &settings(), NOW)[0].text.english();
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
    assert!(a[0].text.english().contains("Pristine"));
    assert_eq!(a[0].priority, 1);
    let mut q = queue();
    assert!(q.accept(&e, &s, NOW));
    e["dedupKey"] = json!("new-material");
    assert!(!q.accept(&e, &s, NOW));
    e["miningFindings"][0]["source"] = json!("community");
    assert!(scripts(&e, &s, NOW).is_empty());
    let mut s = s;
    s.options.insert("miningCommunity".into(), true);
    assert!(scripts(&e, &s, NOW)[0]
        .text
        .english()
        .contains("Community reports"));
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
    assert!(scripts(&e, &s, NOW)[0].text.english().contains("possible"));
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
        .contains("No voice is available"));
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
    assert_eq!(rows[0].text.english(), "Shields offline.");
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

fn scheduled(id: &str, priority: u8, protected: bool, due: i64) -> Job {
    Job {
        preview_voice: None,
        id: id.into(),
        script: Script {
            category: "other".into(),
            kind: "synthetic".into(),
            text: id.into(),
            priority,
            repeat: String::new(),
            due,
        },
        context: context(),
        created: NOW,
        expires: NOW + MAX_AGE_MS,
        test: false,
        protected,
    }
}
#[test]
fn critical_alerts_cut_off_any_lower_line_and_urgent_ones_only_unprotected_routine_lines() {
    let routine = scheduled("routine", 3, false, NOW);
    let protected_routine = scheduled("protected", 3, true, NOW);
    let urgent = scheduled("urgent", 1, false, NOW);
    let critical = scheduled("critical", 0, false, NOW);

    let mut q = queue();
    q.push(scheduled("waiting critical", 0, false, NOW));
    assert!(q.preempts(&routine, NOW));
    assert!(q.preempts(&protected_routine, NOW));
    assert!(q.preempts(&urgent, NOW));
    assert!(!q.preempts(&critical, NOW));

    let mut q = queue();
    q.push(scheduled("waiting urgent", 1, false, NOW));
    assert!(q.preempts(&routine, NOW));
    assert!(!q.preempts(&protected_routine, NOW));
    assert!(!q.preempts(&urgent, NOW));
    assert!(!q.preempts(&critical, NOW));

    let mut q = queue();
    q.push(scheduled("later critical", 0, false, NOW + 1));
    assert!(!q.preempts(&routine, NOW), "a line not yet due waits");
}
#[test]
fn saved_kokoro_profiles_load_as_their_supertonic_twins() {
    let saved: Settings = serde_json::from_value(json!({
        "profiles": {"hge": {"voice": "kokoro:bm_george"}, "mining": {"voice": "kokoro:am_santa"}}
    }))
    .unwrap();
    let settings = saved.normalized();
    assert_eq!(settings.profiles["hge"].voice, "supertonic:GEORGE");
    assert_eq!(settings.profiles["mining"].voice, "");
}
#[test]
fn new_installs_speak_draven_at_plus_three_and_emma_for_exobiology() {
    let defaults = Settings::default();
    for category in ["hge", "mining", "other"] {
        assert_eq!(defaults.profiles[category].voice, "supertonic:M5");
        assert_eq!(defaults.profiles[category].rate, 3);
    }
    assert_eq!(defaults.profiles["exobiology"].voice, "supertonic:EMMA");
    assert_eq!(defaults.profiles["exobiology"].rate, 0);
    let supertonic = |id: &str, gender: &str| Voice {
        id: id.into(),
        name: id.into(),
        gender: gender.into(),
        language: "Multilingual".into(),
    };
    let mut c = catalog();
    c.voices.extend([
        supertonic("supertonic:M1", "Male"),
        supertonic("supertonic:M5", "Male"),
        supertonic("supertonic:F1", "Female"),
        supertonic("supertonic:EMMA", "Female"),
    ]);
    assert_eq!(select_voice(&c, "hge", "").unwrap().0.id, "supertonic:M5");
    assert_eq!(
        select_voice(&c, "exobiology", "").unwrap().0.id,
        "supertonic:EMMA"
    );
}
#[test]
fn hud_alerts_follow_local_speech_settings_unless_elite_intel_speaks_them() {
    let mut local = settings();
    local.categories.insert("other".into(), true);
    assert!(speaks_hud_alert(&local, false, 4));
    let off = Settings {
        enabled: false,
        ..local.clone()
    };
    assert!(!speaks_hud_alert(&off, false, 0));
    assert!(speaks_hud_alert(&off, true, 4));
    let mut no_other = local.clone();
    no_other.categories.insert("other".into(), false);
    assert!(!speaks_hud_alert(&no_other, false, 0));
    assert!(speaks_hud_alert(&no_other, true, 4));
    let important = Settings {
        important_only: true,
        ..local
    };
    assert!(speaks_hud_alert(&important, false, 1));
    assert!(!speaks_hud_alert(&important, false, 3));
    assert!(speaks_hud_alert(&important, true, 3));
}
#[test]
fn an_untouched_default_voice_that_is_not_installed_speaks_as_automatic_at_rate_zero() {
    let windows_only = catalog();
    let mut queue = queue();
    let s = settings();
    queue.accept(&event("hge", "hge"), &s, NOW);
    let job = queue.next(NOW).unwrap();
    let defaults = Settings {
        profiles: Settings::default().profiles,
        ..s.clone()
    };
    let mut p = Fake::default();
    let played = play_job(&mut p, &job, &defaults, &windows_only).unwrap();
    assert_eq!(played.voice.id, "male");
    assert_eq!(played.warning, None, "nobody chose the missing voice");
    assert_eq!(
        p.calls[0].2, 0,
        "Draven's +3 is not applied to a substitute"
    );

    let mut with_draven = windows_only.clone();
    with_draven.voices.push(Voice {
        id: DEFAULT_MALE_VOICE.into(),
        name: "Draven".into(),
        gender: "Male".into(),
        language: "Multilingual".into(),
    });
    let played = play_job(&mut p, &job, &defaults, &with_draven).unwrap();
    assert_eq!(played.voice.id, DEFAULT_MALE_VOICE);
    assert_eq!(
        p.calls[1].2, DEFAULT_MALE_RATE,
        "installed, Draven speaks as chosen"
    );

    let mut faster = defaults.clone();
    faster.profiles.get_mut("hge").unwrap().rate = 5;
    let played = play_job(&mut p, &job, &faster, &windows_only).unwrap();
    assert!(
        played.warning.is_some(),
        "a profile the commander changed keeps its warning"
    );
    assert_eq!(p.calls[2].2, 5);
}
