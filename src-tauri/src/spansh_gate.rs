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
    /// Consent or runtime state changed while this request waited for a slot.
    Cancelled,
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
            GateError::Cancelled => write!(
                f,
                "Spansh request cancelled because permission or runtime state changed"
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
async fn acquire(state: &Mutex<Gate>) -> Result<(), GateError> {
    loop {
        let wait = state
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .claim(Instant::now(), jitter());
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
    send_if(&mut build, || true).await
}

/// Sends only while `allowed` still holds, checking after every slot wait and before each attempt.
pub async fn send_if<F, G>(mut build: F, allowed: G) -> Result<reqwest::Response, GateError>
where
    F: FnMut() -> reqwest::RequestBuilder,
    G: FnMut() -> bool,
{
    send_on(&GATE, &mut build, allowed).await
}

async fn send_on<F, G>(
    state: &Mutex<Gate>,
    build: &mut F,
    mut allowed: G,
) -> Result<reqwest::Response, GateError>
where
    F: FnMut() -> reqwest::RequestBuilder,
    G: FnMut() -> bool,
{
    let mut attempt = 0;
    loop {
        acquire(state).await?;
        if !allowed() {
            return Err(GateError::Cancelled);
        }
        let response = build().send().await.map_err(GateError::Network)?;
        let status = response.status().as_u16();
        if !is_throttle(status) {
            if response.status().is_success() {
                state.lock().unwrap_or_else(|e| e.into_inner()).succeeded();
            }
            return Ok(response);
        }
        let delay = state.lock().unwrap_or_else(|e| e.into_inner()).throttled(
            Instant::now(),
            retry_after(&response),
            jitter(),
        );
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

    fn block_on<T>(future: impl std::future::Future<Output = T>) -> T {
        tokio::runtime::Builder::new_current_thread()
            .enable_io()
            .enable_time()
            .build()
            .unwrap()
            .block_on(future)
    }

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

    #[test]
    fn queued_request_is_rejected_after_its_slot_wait() {
        use std::sync::atomic::{AtomicUsize, Ordering};

        let state = Mutex::new(Gate::new());
        state.lock().unwrap().next_start = Some(Instant::now() + Duration::from_millis(10));
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let address = listener.local_addr().unwrap();
        let builds = AtomicUsize::new(0);
        let client = reqwest::Client::new();
        let mut build = || {
            builds.fetch_add(1, Ordering::SeqCst);
            client.get(format!("http://{address}/spansh"))
        };

        let result = block_on(send_on(&state, &mut build, || false));
        assert!(matches!(result, Err(GateError::Cancelled)));
        assert_eq!(builds.load(Ordering::SeqCst), 0);
        assert_eq!(
            listener.accept().unwrap_err().kind(),
            std::io::ErrorKind::WouldBlock
        );
    }

    #[test]
    fn revoked_consent_stops_a_throttled_retry() {
        use std::io::{Read, Write};
        use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let consented = std::sync::Arc::new(AtomicBool::new(true));
        let requests = std::sync::Arc::new(AtomicUsize::new(0));
        let server_consent = consented.clone();
        let server_requests = requests.clone();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = [0; 2048];
            let _ = stream.read(&mut request);
            server_requests.fetch_add(1, Ordering::SeqCst);
            server_consent.store(false, Ordering::SeqCst);
            stream
                .write_all(
                    b"HTTP/1.1 429 Too Many Requests\r\nRetry-After: 0\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                )
                .unwrap();
        });
        let state = Mutex::new(Gate::new());
        let client = reqwest::Client::new();
        let url = format!("http://{address}/spansh");
        let mut build = || client.get(&url);

        let result = block_on(send_on(&state, &mut build, || {
            consented.load(Ordering::SeqCst)
        }));
        server.join().unwrap();
        assert!(matches!(result, Err(GateError::Cancelled)));
        assert_eq!(requests.load(Ordering::SeqCst), 1);
    }
}
