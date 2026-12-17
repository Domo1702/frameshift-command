use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Condvar, Mutex,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

struct Request {
    directory: PathBuf,
    cancelled: Arc<AtomicBool>,
}

#[derive(Default)]
struct Requests {
    pending: Option<Request>,
    current: Option<Arc<AtomicBool>>,
    closed: bool,
}

/// One owned worker. A new selection replaces the pending request and cancels the current scan.
pub(crate) struct JournalWorker {
    requests: Arc<(Mutex<Requests>, Condvar)>,
    handle: Mutex<Option<JoinHandle<()>>>,
}

impl JournalWorker {
    pub(crate) fn start(
        run: impl Fn(PathBuf, &AtomicBool) + Send + 'static,
    ) -> std::io::Result<Self> {
        let requests = Arc::new((Mutex::new(Requests::default()), Condvar::new()));
        let mailbox = requests.clone();
        let handle = thread::Builder::new()
            .name("journal".into())
            .spawn(move || {
                let (requests, wake) = &*mailbox;
                loop {
                    let request = {
                        let Ok(state) = requests.lock() else { return };
                        let Ok(ref mut state) = wake
                            .wait_while(state, |state| !state.closed && state.pending.is_none())
                        else {
                            return;
                        };
                        if state.closed {
                            return;
                        }
                        state
                            .pending
                            .take()
                            .expect("worker wakes for a request or shutdown")
                    };
                    run(request.directory, &request.cancelled);
                }
            })?;
        Ok(Self {
            requests,
            handle: Mutex::new(Some(handle)),
        })
    }

    pub(crate) fn connect(&self, directory: PathBuf) -> crate::db::Result<()> {
        let (requests, wake) = &*self.requests;
        let mut state = requests
            .lock()
            .map_err(|_| "Journal worker is unavailable")?;
        if state.closed {
            return Err("Journal worker is shutting down".into());
        }
        if let Some(current) = &state.current {
            current.store(true, Ordering::Release);
        }
        let cancelled = Arc::new(AtomicBool::new(false));
        state.current = Some(cancelled.clone());
        state.pending = Some(Request {
            directory,
            cancelled,
        });
        wake.notify_one();
        Ok(())
    }

    pub(crate) fn disconnect(&self) {
        self.stop(false);
    }

    fn stop(&self, close: bool) {
        let (requests, wake) = &*self.requests;
        if let Ok(mut state) = requests.lock() {
            if let Some(current) = state.current.take() {
                current.store(true, Ordering::Release);
            }
            state.pending = None;
            state.closed |= close;
            wake.notify_one();
        }
    }

    pub(crate) fn shutdown(&self, deadline: Instant) {
        self.stop(true);
        join_before(&self.handle, deadline, "journal");
    }
}

impl Drop for JournalWorker {
    fn drop(&mut self) {
        self.stop(true);
    }
}

/// Synchronous OS and SQLite calls can outlive cancellation. The process owns the final deadline.
pub(crate) fn join_before(handle: &Mutex<Option<JoinHandle<()>>>, deadline: Instant, name: &str) {
    let Ok(mut guard) = handle.lock() else { return };
    let Some(worker) = guard.as_ref() else { return };
    while !worker.is_finished() && Instant::now() < deadline {
        thread::park_timeout(Duration::from_millis(5));
    }
    if !worker.is_finished() {
        tracing::warn!(
            worker = name,
            "Worker still in progress at shutdown deadline"
        );
        return;
    }
    if guard.take().is_some_and(|handle| handle.join().is_err()) {
        tracing::error!(worker = name, "Worker panicked");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replacing_a_blocked_request_runs_only_the_latest_selection() {
        use std::sync::mpsc;
        let (entered, observed) = mpsc::channel();
        let (release, proceed) = mpsc::channel();
        let worker = JournalWorker::start(move |directory, cancelled| {
            entered
                .send((directory.clone(), cancelled.load(Ordering::Acquire)))
                .unwrap();
            if directory == std::path::Path::new("blocked") {
                proceed.recv_timeout(Duration::from_secs(2)).unwrap();
                assert!(cancelled.load(Ordering::Acquire));
            }
        })
        .unwrap();
        worker.connect("blocked".into()).unwrap();
        assert_eq!(
            observed.recv_timeout(Duration::from_secs(2)).unwrap(),
            ("blocked".into(), false)
        );
        worker.connect("superseded".into()).unwrap();
        worker.connect("latest".into()).unwrap();
        assert!(observed.try_recv().is_err());
        release.send(()).unwrap();
        assert_eq!(
            observed.recv_timeout(Duration::from_secs(2)).unwrap(),
            ("latest".into(), false)
        );
        worker.shutdown(Instant::now() + Duration::from_secs(2));
        assert!(worker.handle.lock().unwrap().is_none());
        assert!(worker.connect("closed".into()).is_err());
    }
}
