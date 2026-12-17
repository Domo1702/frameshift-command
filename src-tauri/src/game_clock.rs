//! Watcher-local estimate of the offset between the PC clock and live game timestamps.

use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

const CORRECTION_THRESHOLD_MS: u64 = 5_000;
const SAMPLING_TOLERANCE_MS: u64 = 2_500;
const MAX_OFFSET_MS: u64 = 24 * 60 * 60 * 1_000;
const SAMPLE_LIFETIME: Duration = Duration::from_secs(5 * 60);
const CONFIRMATION_WINDOW: Duration = Duration::from_secs(2 * 60);
const MAX_SAMPLES: usize = 32;

#[derive(Clone, Copy, Debug)]
struct Sample {
    read_at: Instant,
    game_stamp_ms: i64,
    offset_ms: i64,
}

#[derive(Debug, Default)]
pub(crate) struct GameClock {
    recent: VecDeque<Sample>,
    pending: Option<Sample>,
    last_read: Option<(Instant, i64)>,
}

impl GameClock {
    pub(crate) fn update(&mut self, read_at: Instant, wall_ms: i64, live_stamp_ms: Option<i64>) {
        if let Some((previous_at, previous_wall_ms)) = self.last_read {
            let elapsed_ms = read_at.saturating_duration_since(previous_at).as_millis() as i64;
            if wall_ms
                .saturating_sub(previous_wall_ms)
                .abs_diff(elapsed_ms)
                > SAMPLING_TOLERANCE_MS
            {
                // WHY: samples from before a wall-clock step use a different clock baseline.
                self.recent.clear();
                self.pending = None;
            }
        }
        self.last_read = Some((read_at, wall_ms));
        self.recent
            .retain(|sample| read_at.saturating_duration_since(sample.read_at) < SAMPLE_LIFETIME);
        if self.pending.is_some_and(|sample| {
            read_at.saturating_duration_since(sample.read_at) >= CONFIRMATION_WINDOW
        }) {
            self.pending = None;
        }
        if let Some(game_stamp_ms) = live_stamp_ms {
            self.observe(Sample {
                read_at,
                game_stamp_ms,
                offset_ms: wall_ms.saturating_sub(game_stamp_ms),
            });
        }
    }

    fn observe(&mut self, sample: Sample) {
        if sample.offset_ms.unsigned_abs() > MAX_OFFSET_MS
            || self
                .recent
                .back()
                .is_some_and(|last| sample.game_stamp_ms <= last.game_stamp_ms)
        {
            return;
        }
        if self
            .estimate_ms()
            .is_some_and(|offset| offset.abs_diff(sample.offset_ms) <= SAMPLING_TOLERANCE_MS)
        {
            self.pending = None;
            self.recent.push_back(sample);
            if self.recent.len() > MAX_SAMPLES {
                self.recent.pop_front();
            }
            return;
        }
        if let Some(pending) = self.pending {
            // WHY: two advancing stamps on separate reads are evidence of a live clock. A single
            // future stamp or a buffered batch can otherwise pin the minimum indefinitely.
            if sample.read_at > pending.read_at
                && sample.game_stamp_ms > pending.game_stamp_ms
                && pending.offset_ms.abs_diff(sample.offset_ms) <= SAMPLING_TOLERANCE_MS
            {
                self.recent.clear();
                self.recent.extend([pending, sample]);
                self.pending = None;
                return;
            }
        }
        self.pending = Some(sample);
    }

    pub(crate) fn estimate_ms(&self) -> Option<i64> {
        self.recent.iter().map(|sample| sample.offset_ms).min()
    }

    pub(crate) fn correction_ms(&self) -> i64 {
        self.estimate_ms()
            .filter(|offset| offset.unsigned_abs() > CORRECTION_THRESHOLD_MS)
            .unwrap_or(0)
    }

    pub(crate) fn warning(&self) -> Option<String> {
        clock_warning(self.estimate_ms()?)
    }
}

fn clock_warning(offset_ms: i64) -> Option<String> {
    const HOUR_MS: u64 = 3_600_000;
    let difference = offset_ms.unsigned_abs();
    if difference <= 59_000 {
        return None;
    }
    let hours = (difference + HOUR_MS / 2) / HOUR_MS;
    if hours > 0 && difference.abs_diff(hours * HOUR_MS) <= 60_000 {
        let unit = if hours == 1 { "hour" } else { "hours" };
        let direction = if offset_ms < 0 { "behind" } else { "ahead of" };
        return Some(format!("Your PC clock is about {hours} {unit} {direction} the game clock. Check the Windows clock, time zone and 'Set time automatically'."));
    }
    Some("Your PC clock and the game timestamps differ by about a minute or more. Check the Windows clock and 'Set time automatically'.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn confirms_a_live_offset_and_keeps_the_smallest_recent_sample() {
        let origin = Instant::now();
        let mut clock = GameClock::default();
        clock.update(origin, 100_000, Some(129_300));
        assert_eq!(clock.correction_ms(), 0);
        clock.update(origin + Duration::from_secs(1), 101_000, Some(131_000));
        clock.update(origin + Duration::from_secs(2), 102_000, Some(131_500));
        assert_eq!(clock.estimate_ms(), Some(-30_000));
        clock.update(origin + Duration::from_secs(3), 103_000, Some(3_703_000));
        clock.update(origin + Duration::from_secs(4), 104_000, Some(134_000));
        assert_eq!(clock.correction_ms(), -30_000);

        clock.update(origin + Duration::from_secs(305), 405_000, None);
        assert_eq!(clock.estimate_ms(), None);
    }

    #[test]
    fn wall_clock_step_discards_old_samples_and_recovers_without_reconnect() {
        let origin = Instant::now();
        let mut clock = GameClock::default();
        clock.update(origin, 100_000, Some(3_700_000));
        clock.update(origin + Duration::from_secs(1), 101_000, Some(3_701_000));
        assert_eq!(clock.correction_ms(), -3_600_000);
        assert!(clock.warning().unwrap().contains("1 hour behind"));

        clock.update(origin + Duration::from_secs(2), 3_702_000, Some(3_702_000));
        assert_eq!(clock.estimate_ms(), None);
        assert_eq!(clock.warning(), None);
        clock.update(origin + Duration::from_secs(3), 3_703_000, Some(3_703_000));
        assert_eq!(clock.estimate_ms(), Some(0));
    }

    #[test]
    fn small_offsets_leave_the_wall_clock_in_use_and_warnings_describe_larger_skew() {
        let origin = Instant::now();
        let mut clock = GameClock::default();
        clock.update(origin, 100_000, Some(95_000));
        clock.update(origin + Duration::from_secs(1), 101_000, Some(96_000));
        assert_eq!(clock.estimate_ms(), Some(5_000));
        assert_eq!(clock.correction_ms(), 0);
        assert_eq!(clock_warning(0), None);
        assert_eq!(clock_warning(-59_000), None);
        assert!(clock_warning(90_000).unwrap().contains("a minute"));
        assert!(clock_warning(3_600_000)
            .unwrap()
            .contains("1 hour ahead of"));
        assert!(clock_warning(-3_600_000).unwrap().contains("1 hour behind"));
    }
}
