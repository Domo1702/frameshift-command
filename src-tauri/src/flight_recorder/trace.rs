//! Closed observations at the journal, HUD, helper and WebView boundaries.
pub(crate) use super::wire::*;
use super::{
    schema::{Component, Context, Observation, Payload},
    Health, Message, Recorder,
};
use std::{
    cell::RefCell,
    sync::{atomic::Ordering, mpsc::SyncSender, Arc},
    time::{Duration, Instant},
};
use tauri::Manager;

impl Fact {
    fn component(self) -> Component {
        match self {
            Self::WatchSample { .. }
            | Self::Archive { .. }
            | Self::Unchanged { .. }
            | Self::Batch { .. }
            | Self::Commit { .. }
            | Self::Rejected { .. }
            | Self::Admission { .. }
            | Self::Job(_)
            | Self::Scheduler { .. } => Component::Journal,
            Self::Applied { .. } => Component::State,
            Self::Projection { .. } => Component::Hud,
            Self::Playback { .. } => Component::Voice,
            Self::Vr { .. } => Component::Helper,
            Self::Operation { kind, .. } => match kind {
                Operation::WebViewReload => Component::WebView,
                Operation::RouteSave
                | Operation::RouteTrack
                | Operation::RouteProgress
                | Operation::RouteEdit
                | Operation::RouteSettings
                | Operation::RouteLookup => Component::Navigation,
                _ => Component::Provider,
            },
            Self::Snapshot { .. } => Component::Snapshot,
            Self::Production { .. }
            | Self::Adaptive { .. }
            | Self::Ingest { .. }
            | Self::Notice(_)
            | Self::Action { .. }
            | Self::Gate { .. } => Component::Hud,
            Self::Helper(_) | Self::Ack { .. } | Self::Status { .. } | Self::Performance { .. } => {
                Component::Helper
            }
            Self::LocalFallback => Component::Voice,
            Self::Boundary(_) => Component::WebView,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Link {
    generation: u64,
    token: u64,
}

#[derive(Clone)]
pub(crate) struct Producer {
    start: Instant,
    sender: SyncSender<Message>,
    health: Arc<Health>,
}

impl Recorder {
    pub(crate) fn producer(&self) -> Producer {
        Producer {
            start: self.start,
            sender: self.sender.clone(),
            health: self.health.clone(),
        }
    }
    pub(super) fn observe(
        &self,
        generation: u64,
        component: Component,
        payload: Payload,
        context: Context,
    ) -> Option<Link> {
        submit(
            self.start,
            &self.sender,
            &self.health,
            generation,
            component,
            payload,
            context,
        )
    }
}

// A producer token is allocated before submission. Only successfully queued tokens become parents.
fn submit(
    start: Instant,
    sender: &SyncSender<Message>,
    health: &Health,
    generation: u64,
    component: Component,
    payload: Payload,
    mut context: Context,
) -> Option<Link> {
    if generation == 0 || health.generation.load(Ordering::Acquire) != generation {
        return None;
    }
    let token = health.next_token.fetch_add(1, Ordering::Relaxed) + 1;
    context.token = Some(token);
    let mut observation = Observation::new(start, component, payload);
    observation.context = context;
    if sender
        .try_send(Message::Data(generation, observation))
        .is_err()
    {
        health.lost.fetch_add(1, Ordering::Relaxed);
        return None;
    }
    Some(Link { generation, token })
}

#[derive(Default)]
struct ThreadContext {
    producer: Option<Producer>,
    parent: Option<Link>,
    helper: Option<u64>,
}
thread_local! { static LOCAL:RefCell<ThreadContext>=RefCell::new(ThreadContext::default()); }

// Only dedicated journal, voice and supervisor threads install this. Projection tests and
// replay callers do not acquire a desktop handle, initialize a recorder or touch disk.
pub(crate) fn attach(producer: Producer) {
    LOCAL.with_borrow_mut(|local| {
        *local = ThreadContext {
            producer: Some(producer),
            ..Default::default()
        }
    });
}
pub(crate) fn enabled() -> bool {
    LOCAL.with_borrow(|local| {
        local
            .producer
            .as_ref()
            .is_some_and(|p| p.health.generation.load(Ordering::Acquire) != 0)
    })
}

pub(crate) fn parent(link: Option<Link>) {
    LOCAL.with_borrow_mut(|local| local.parent = link);
}
pub(crate) fn during<T>(link: Option<Link>, work: impl FnOnce() -> T) -> T {
    let outer = LOCAL.with_borrow(|local| local.parent);
    parent(link);
    let result = work();
    parent(outer);
    result
}
pub(crate) fn helper_epoch(epoch: u64) {
    LOCAL.with_borrow_mut(|local| local.helper = Some(epoch));
}

pub(crate) fn micros(elapsed: Duration) -> u64 {
    elapsed.as_micros().try_into().unwrap_or(u64::MAX)
}

pub(crate) fn projection(kind: Projection, present: bool, notifications: Option<bool>) {
    record(Fact::Projection {
        kind,
        present,
        notifications,
    });
}
pub(crate) fn record(fact: Fact) -> Option<Link> {
    event(fact, Context::default())
}
pub(crate) fn event(fact: Fact, mut context: Context) -> Option<Link> {
    LOCAL.with_borrow(|local| {
        let p = local.producer.as_ref()?;
        let generation = p.health.generation.load(Ordering::Acquire);
        context.helper_epoch = local.helper;
        context.cause = local
            .parent
            .filter(|l| l.generation == generation)
            .map(|l| l.token);
        submit(
            p.start,
            &p.sender,
            &p.health,
            generation,
            fact.component(),
            Payload::Trace { fact },
            context,
        )
    })
}

/// A command may move between async workers. Retain its own generation and
/// producer rather than installing thread-local state on an executor thread.
pub(crate) struct Span {
    active: Option<(Producer, Link, Instant)>,
    kind: Operation,
}
impl Span {
    pub(crate) fn start(app: &tauri::AppHandle, kind: Operation) -> Self {
        Self::begin(app.try_state::<Recorder>().as_deref(), kind)
    }
    pub(super) fn begin(recorder: Option<&Recorder>, kind: Operation) -> Self {
        let active = recorder.and_then(|r| {
            let generation = r.health.generation.load(Ordering::Acquire);
            let fact = Fact::Operation {
                kind,
                outcome: Outcome::Started,
                elapsed_us: 0,
            };
            let link = r.observe(
                generation,
                fact.component(),
                Payload::Trace { fact },
                Context::default(),
            )?;
            Some((r.producer(), link, Instant::now()))
        });
        Self { active, kind }
    }
    pub(crate) fn finish(&mut self, outcome: Outcome) {
        if let Some((p, link, started)) = self.active.take() {
            let fact = Fact::Operation {
                kind: self.kind,
                outcome,
                elapsed_us: micros(started.elapsed()),
            };
            submit(
                p.start,
                &p.sender,
                &p.health,
                link.generation,
                fact.component(),
                Payload::Trace { fact },
                Context {
                    cause: Some(link.token),
                    ..Default::default()
                },
            );
        }
    }
}
impl Drop for Span {
    fn drop(&mut self) {
        self.finish(Outcome::Abandoned)
    }
}

pub(crate) async fn fetch<T, E>(
    app: &tauri::AppHandle,
    kind: Operation,
    work: impl std::future::Future<Output = Result<T, E>>,
) -> Result<T, E> {
    let mut span = Span::start(app, kind);
    let response = work.await;
    span.finish(if response.is_ok() {
        Outcome::Succeeded
    } else {
        Outcome::Failed
    });
    response
}

pub(crate) fn direct(app: &tauri::AppHandle, fact: Fact, revision: Option<u64>) {
    if let Some(recorder) = app.try_state::<Recorder>() {
        let generation = recorder.health.generation.load(Ordering::Acquire);
        let cause = LOCAL.with_borrow(|local| {
            local
                .parent
                .filter(|l| l.generation == generation)
                .map(|l| l.token)
        });
        recorder.observe(
            generation,
            fact.component(),
            Payload::Trace { fact },
            Context {
                revision,
                cause,
                ..Default::default()
            },
        );
    }
}

impl Recorder {
    pub(super) fn boundary(&self, generation: u32, boundary: Boundary) -> bool {
        let generation = u64::from(generation);
        if generation == 0 || self.health.generation.load(Ordering::Acquire) != generation {
            return false;
        }
        // One atomic window for the main WebView. A malformed or noisy sender cannot
        // reserve the entire recorder queue. Never wait for a token.
        let window = self.start.elapsed().as_secs() << 16;
        let previous = self.health.web_budget.load(Ordering::Relaxed);
        let next = if previous < window {
            window + 1
        } else {
            previous + 1
        };
        if next.saturating_sub(window) > 128
            || self
                .health
                .web_budget
                .compare_exchange(previous, next, Ordering::Relaxed, Ordering::Relaxed)
                .is_err()
        {
            self.health.lost.fetch_add(1, Ordering::Relaxed);
            return true;
        }
        let mut context = Context::default();
        match boundary {
            Boundary::Snapshot { revision, .. } => context.revision = revision.map(u64::from),
            Boundary::Intel { epoch, request, .. } => {
                context.connection_epoch = Some(epoch.into());
                context.request = request.map(u64::from);
            }
            Boundary::Loss { .. } => {}
        }
        self.observe(
            generation,
            Component::WebView,
            Payload::Trace {
                fact: Fact::Boundary(boundary),
            },
            context,
        );
        true
    }
}

#[tauri::command]
pub(crate) fn recorder_boundary(
    window: tauri::WebviewWindow,
    recorder: tauri::State<'_, Recorder>,
    generation: u32,
    boundary: Boundary,
) -> bool {
    window.label() == "main" && recorder.boundary(generation, boundary)
}
