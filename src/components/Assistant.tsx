import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Sparkles } from 'lucide-react';
import type { Commander } from '../lib/types';
import { command, desktop } from '../lib/bridge';
import { errorText } from '../lib/utils';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { ViewHeading } from './Inventory';
import { evaluate, proposalDraft, type Build } from '../lib/builder';
import { formatNumber } from '../lib/utils';
type Message = { role: 'user' | 'assistant'; content: string; drafts?: Build[] };
export function Assistant({
  c,
  initialQuestion,
  enabled,
  keyConfigured,
  model,
  demo,
  applyDraft,
}: {
  c?: Commander;
  initialQuestion: string;
  enabled: boolean;
  keyConfigured: boolean;
  model: string;
  demo: boolean;
  applyDraft: (build: Build) => void;
}) {
  const requestVersion = useRef(0);
  const [question, setQuestion] = useState(initialQuestion),
    [messages, setMessages] = useState<Message[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  // A new question from outside replaces the draft; a new commander or mode starts a new conversation.
  const [questionFor, setQuestionFor] = useState(initialQuestion);
  if (questionFor !== initialQuestion) {
    setQuestionFor(initialQuestion);
    setQuestion(initialQuestion);
  }
  const conversation = `${c?.id ?? ''}:${demo}`;
  const [conversationFor, setConversationFor] = useState(conversation);
  if (conversationFor !== conversation) {
    setConversationFor(conversation);
    setMessages([]);
    setError('');
    setBusy(false);
  }
  useEffect(() => {
    // Answers still on their way belong to the previous conversation.
    requestVersion.current += 1;
  }, [conversation]);
  const ready = !!c && enabled && keyConfigured && desktop;
  async function submit() {
    if (!ready || !question.trim() || busy) return;
    const q = question.trim();
    const version = ++requestVersion.current;
    setBusy(true);
    setError('');
    setMessages((m) => [...m, { role: 'user', content: q }]);
    setQuestion('');
    try {
      const answer = await command<{ text: string; proposals: unknown[] }>('ask_ai', {
        question: q,
        model,
        commanderId: c.id,
      });
      if (version !== requestVersion.current) return;
      const drafts = (answer.proposals ?? []).slice(0, 3).map(proposalDraft);
      setMessages((m) => [...m, { role: 'assistant', content: answer.text, drafts }]);
    } catch (e) {
      if (version === requestVersion.current) setError(errorText(e));
    } finally {
      if (version === requestVersion.current) setBusy(false);
    }
  }
  return (
    <>
      <ViewHeading
        eyebrow="ON-DEMAND RESEARCH & PLANNING"
        title="AI Search"
        detail="A text-only assistant, grounded in read-only commander records."
      />
      <Panel
        title="Command Assistant"
        icon={Sparkles}
        action={<span className="evidence">{model}</span>}
      >
        {!ready && (
          <div className="info-banner">
            {!desktop
              ? 'AI requests require the Windows desktop app.'
              : !c
                ? 'Import a commander before asking about local records.'
                : !enabled
                  ? 'Enable on-demand commander data sharing in Settings.'
                  : 'Store an OpenAI API key in Settings to enable the assistant.'}
          </div>
        )}
        {demo && (
          <p className="orange">
            Commander context is simulated. Any answer concerns simulated records.
          </p>
        )}
        <div className="assistant-messages" aria-live="polite">
          {!messages.length && (
            <div className="assistant-welcome">
              <div className="assistant-icon">
                <Sparkles size={30} />
              </div>
              <h3>Your next move, informed.</h3>
              <p>
                Ask about your recorded fleet, engineering access, materials, accepted missions, or
                observed hotspots.
              </p>
              <div className="quick-prompts">
                {[
                  'Show my available ships.',
                  'Which engineers have I unlocked?',
                  'Show my confirmed local HGE observations.',
                  'What materials are in my inventory?',
                ].map((q) => (
                  <button key={q} onClick={() => setQuestion(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div className={`message message-${m.role}`} key={i}>
              <span className="eyebrow">{m.role === 'user' ? 'YOU' : 'FRAMESHIFT COMMAND'}</span>
              <div>{m.content}</div>
              {m.drafts?.map((b) => {
                const stats = evaluate(b);
                return (
                  <div className="draft-review" key={b.id}>
                    <h3>{b.name}</h3>
                    <p>
                      Starter draft · {b.ship} · {formatNumber(stats.cost)} Cr catalog cost ·{' '}
                      {formatNumber(stats.range)} LY modeled jump ·{' '}
                      {formatNumber(stats.cargoCapacity)} t cargo
                    </p>
                    <p>
                      {formatNumber(stats.power)} / {formatNumber(stats.availablePower)} MW power
                    </p>
                    {stats.power > stats.availablePower && (
                      <p className="orange">Power demand exceeds fitted plant output.</p>
                    )}
                    {stats.errors.map((e) => (
                      <p key={e} className="error-line">
                        {e}
                      </p>
                    ))}
                    <p className="subtle">
                      Review equipment, engineer access and stock before purchase. Applying opens an
                      editable draft; inventory and saved builds change only through their own
                      explicit actions.
                    </p>
                    <Button
                      disabled={stats.errors.length > 0}
                      onClick={() => applyDraft({ ...b, commanderId: c?.id })}
                    >
                      Apply draft to planner
                    </Button>
                  </div>
                );
              })}
            </div>
          ))}
          {busy && (
            <p role="status" className="cyan">
              Consulting recorded evidence…
            </p>
          )}
        </div>
        {error && (
          <p className="error-line" role="alert">
            {error}
          </p>
        )}
        <form
          className="assistant-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about your commander…"
            aria-label="AI question"
            maxLength={4000}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!ready || busy || !question.trim()}
            aria-label="Send AI question"
          >
            <ArrowUp size={18} />
          </Button>
        </form>
        <p className="subtle">
          Sent only when you submit. {model} · OpenAI Responses API · API usage may incur charges.
          Keys stay in your system credential store. Build changes require your manual review.
        </p>
      </Panel>
    </>
  );
}
