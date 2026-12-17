//! Process-wide pacing for every request sent to spansh.co.uk.
//!
//! Spansh temporarily blocks clients that send bursts. Several code paths
//! (nearby searches, market searches, navigation lookups) reach Spansh at the
//! same time, so they all pass through this one gate:
//!
//! * request starts are spaced by a minimum interval plus random jitter;
//! * a 429 or 5xx response puts every caller into a shared cool-down, using
//!   `Retry-After` when Spansh sends it and exponential backoff otherwise;
//! * a request that is throttled is retried a bounded number of times;
//! * a cool-down that is too long fails fast instead of stalling the UI, so
//!   callers can fall back to cached reports.
//!
//! The pacing mirrors the Elite Intel Spansh client, which polls about every
//! four seconds with up to one second of jitter.

use std::fmt;
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[cfg(not(test))]
mod tuning {
    use std::time::Duration;
    pub const MIN_INTERVAL: Duration = Duration::from_millis(3_000);
    pub const JITTER_MS: u64 = 1_000;
    pub const BACKOFF_START: Duration = Duration::from_secs(5);
    pub const BACKOFF_MAX: Duration = Duration::from_secs(300);
    pub const MAX_WAIT: Duration = Duration::from_secs(45);
}
#[cfg(test)]
mod tuning {
    use std::time::Duration;
    pub const MIN_INTERVAL: Duration = Duration::from_millis(5);
    pub const JITTER_MS: u64 = 1;
    pub const BACKOFF_START: Duration = Duration::from_millis(10);
    pub const BACKOFF_MAX: Duration = Duration::from_millis(80);
    pub const MAX_WAIT: Duration = Duration::from_millis(200);
}
use tuning::*;

/// Retries after a throttled response before the response is handed back.
const RETRIES: u32 = 2;

#[derive(Debug)]
pub enum GateError {
    /// Spansh asked us to back off for longer than a caller should wait.
    Paused(Duration),
    Network(reqwest::Error),
}

impl fmt::Display for GateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            GateError::Paused(d) => write!(
                f,
                "Spansh asked FrameShift Command to slow down; requests resume in about {}s",
                d.as_secs().max(1)
            ),
            GateError::Network(e) => write!(f, "{e}"),
        }
    }
}

#[derive(Debug)]
struct Gate {
    next_start: Option<Instant>,
    cooldown_until: Option<Instant>,
    backoff: Duration,
}

impl Gate {
    const fn new() -> Self {
        Gate {
            next_start: None,
            cooldown_until: None,
            backoff: Duration::ZERO,
        }
    }

    /// Claims the next request slot, or returns how long to wait first.
    fn claim(&mut self, now: Instant, jitter: Duration) -> Option<Duration> {
        let ready = [self.next_start, self.cooldown_until]
            .into_iter()
            .flatten()
            .fold(now, Instant::max);
        if ready > now {
            return Some(ready - now);
        }
        self.next_start = Some(now + MIN_INTERVAL + jitter);
        None
    }

    /// Records a throttled response and returns the cool-down it imposes.
    fn throttled(
        &mut self,
        now: Instant,
        retry_after: Option<Duration>,
        jitter: Duration,
    ) -> Duration {
        self.backoff = if self.backoff.is_zero() {
            BACKOFF_START
        } else {
            (self.backoff * 2).min(BACKOFF_MAX)
        };
        let delay = retry_after.unwrap_or(self.backoff).min(BACKOFF_MAX) + jitter;
        let until = now + delay;
        self.cooldown_until = Some(self.cooldown_until.map_or(until, |c| c.max(until)));
        delay
    }

    fn succeeded(&mut self) {
        self.backoff = Duration::ZERO;
    }
}

static GATE: Mutex<Gate> = Mutex::new(Gate::new());

fn gate() -> std::sync::MutexGuard<'static, Gate> {
    GATE.lock().unwrap_or_else(|e| e.into_inner())
}

fn jitter() -> Duration {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos() as u64)
        .unwrap_or(0);
    Duration::from_millis(nanos % (JITTER_MS + 1))
}

fn is_throttle(status: u16) -> bool {
    matches!(status, 429 | 502 | 503 | 504)
}

fn retry_after(response: &reqwest::Response) -> Option<Duration> {
    response
        .headers()
        .get(reqwest::header::RETRY_AFTER)?
        .to_str()
        .ok()?
        .trim()
        .parse::<u64>()
        .ok()
        .map(Duration::from_secs)
}

/// Waits for a free slot. Fails fast when a cool-down is longer than `MAX_WAIT`.
async fn acquire() -> Result<(), GateError> {
    loop {
        let wait = gate().claim(Instant::now(), jitter());
        match wait {
            None => return Ok(()),
            Some(d) if d > MAX_WAIT => return Err(GateError::Paused(d)),
            Some(d) => tokio::time::sleep(d).await,
        }
    }
}

/// Sends a Spansh request through the shared gate. `build` is called once per
/// attempt. After the retries are spent, the last throttled response is
/// returned so the caller reports its status as before.
pub async fn send<F>(mut build: F) -> Result<reqwest::Response, GateError>
where
    F: FnMut() -> reqwest::RequestBuilder,
{
    let mut attempt = 0;
    loop {
        acquire().await?;
        let response = build().send().await.map_err(GateError::Network)?;
        let status = response.status().as_u16();
        if !is_throttle(status) {
            if response.status().is_success() {
                gate().succeeded();
            }
            return Ok(response);
        }
        let delay = gate().throttled(Instant::now(), retry_after(&response), jitter());
        tracing::warn!(
            %status,
            pause_ms = delay.as_millis() as u64,
            "Spansh throttled the request; pausing Spansh requests"
        );
        if attempt >= RETRIES {
            return Ok(response);
        }
        attempt += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spaces_request_starts() {
        let mut g = Gate::new();
        let now = Instant::now();
        assert_eq!(g.claim(now, Duration::ZERO), None);
        assert_eq!(g.claim(now, Duration::ZERO), Some(MIN_INTERVAL));
        assert_eq!(g.claim(now + MIN_INTERVAL, Duration::ZERO), None);
    }

    #[test]
    fn throttling_backs_off_exponentially_and_resets() {
        let mut g = Gate::new();
        let now = Instant::now();
        assert_eq!(g.throttled(now, None, Duration::ZERO), BACKOFF_START);
        assert_eq!(g.throttled(now, None, Duration::ZERO), BACKOFF_START * 2);
        for _ in 0..10 {
            g.throttled(now, None, Duration::ZERO);
        }
        assert_eq!(g.backoff, BACKOFF_MAX);
        assert_eq!(g.claim(now, Duration::ZERO), Some(BACKOFF_MAX));
        g.succeeded();
        assert_eq!(g.throttled(now, None, Duration::ZERO), BACKOFF_START);
    }

    #[test]
    fn retry_after_wins_but_is_capped() {
        let mut g = Gate::new();
        let now = Instant::now();
        let hint = Duration::from_millis(30);
        assert_eq!(g.throttled(now, Some(hint), Duration::ZERO), hint);
        let mut g = Gate::new();
        assert_eq!(
            g.throttled(now, Some(Duration::from_secs(3_600)), Duration::ZERO),
            BACKOFF_MAX
        );
    }

    #[test]
    fn cooldown_never_shrinks() {
        let mut g = Gate::new();
        let now = Instant::now();
        g.throttled(now, Some(Duration::from_millis(70)), Duration::ZERO);
        g.throttled(now, Some(Duration::from_millis(10)), Duration::ZERO);
        assert_eq!(
            g.claim(now, Duration::ZERO),
            Some(Duration::from_millis(70))
        );
    }

    #[test]
    fn throttle_statuses() {
        assert!(is_throttle(429) && is_throttle(503));
        assert!(!is_throttle(200) && !is_throttle(400) && !is_throttle(404));
    }
}
