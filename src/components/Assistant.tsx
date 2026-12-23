import { useTranslation } from 'react-i18next';
import type { AiModel } from '../lib/generated/AiModel';
import { askAssistant } from '../lib/assistant';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Sparkles } from 'lucide-react';
import type { Commander } from '../lib/types';
import { desktop } from '../lib/bridge';
import { localizedErrorText, localizedText } from '../lib/localized-text';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { ViewHeading } from './Inventory';
import { evaluate, proposalDraft, type Build } from '../lib/builder';
import { formatNumber } from '../lib/utils';
import { shipName } from '../lib/catalog';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
type Message = {
  role: 'user' | 'assistant';
  content: string;
  drafts?: Build[];
  partialReports?: boolean;
};
export function Assistant({
  c,
  initialQuestion,
  enabled,
  keyConfigured,
  model,
  demo,
  applyDraft,
}: {
  c?: Commander | undefined;
  initialQuestion: string;
  enabled: boolean;
  keyConfigured: boolean;
  model: AiModel;
  demo: boolean;
  applyDraft: (build: Build) => void;
}) {
  const { t: l10n, i18n } = useTranslation('common');
  const termLocale = useGameTermLocale();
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
      const answer = await askAssistant(q, model, c.id);
      if (version !== requestVersion.current) return;
      const drafts = (answer.proposals ?? []).slice(0, 3).map(proposalDraft);
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: answer.text, drafts, partialReports: answer.partialReports },
      ]);
    } catch (e) {
      if (version === requestVersion.current) setError(localizedErrorText(i18n, e));
    } finally {
      if (version === requestVersion.current) setBusy(false);
    }
  }
  return (
    <>
      <ViewHeading
        eyebrow="ON-DEMAND RESEARCH & PLANNING"
        title={l10n('assistant.title.aiSearch')}
        detail="A text-only assistant, grounded in read-only commander records."
      />
      <Panel
        title={l10n('assistant.title.commandAssistant')}
        icon={Sparkles}
        action={<span className="evidence">{model}</span>}
      >
        {!ready && (
          <div className="info-banner">
            {!desktop
              ? l10n('assistant.text.aiRequestsRequire')
              : !c
                ? l10n('assistant.text.importCommanderBefore')
                : !enabled
                  ? l10n('assistant.text.enableDemandCommander')
                  : l10n('assistant.text.storeOpenaiApi')}
          </div>
        )}
        {demo && <p className="orange">{l10n('assistant.text.commanderContextSimulated')}</p>}
        <div className="assistant-messages" aria-live="polite">
          {!messages.length && (
            <div className="assistant-welcome">
              <div className="assistant-icon">
                <Sparkles size={30} />
              </div>
              <h3>{l10n('assistant.heading.nextMoveInformed')}</h3>
              <p>{l10n('assistant.text.askAboutRecorded')}</p>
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
              <span className="eyebrow">
                {m.role === 'user' ? 'YOU' : l10n('assistant.text.frameshiftCommand')}
              </span>
              <div>{m.content}</div>
              {m.partialReports && (
                <p className="orange">{l10n('assistant.text.partialCachedReports')}</p>
              )}
              {m.drafts?.map((b) => {
                const stats = evaluate(b);
                return (
                  <div className="draft-review" key={b.id}>
                    <h3>{b.name}</h3>
                    <p>
                      {l10n('assistant.message.starterDraft', {
                        ship: gameLabel(termLocale, 'ship', b.ship, shipName(b.ship)),
                        value2: formatNumber(stats.cost),
                        value3: ' ',
                        value4: formatNumber(stats.range),
                        value5: ' ',
                        value6: formatNumber(stats.cargoCapacity),
                      })}
                    </p>
                    <p>
                      {l10n('assistant.message.mwPower', {
                        value: formatNumber(stats.power),
                        value2: formatNumber(stats.availablePower),
                      })}
                    </p>
                    {stats.power > stats.availablePower && (
                      <p className="orange">{l10n('assistant.text.powerDemandExceeds')}</p>
                    )}
                    {/* Findings are derived on each render and never reordered; two can read alike, so their place keys them. */}
                    {stats.messages.errors.map((e, i) => (
                      <p key={i} className="error-line">
                        {localizedText(i18n, e)}
                      </p>
                    ))}
                    <p className="subtle">{l10n('assistant.text.reviewEquipmentEngineer')}</p>
                    <Button
                      disabled={stats.errors.length > 0}
                      onClick={() => applyDraft({ ...b, commanderId: c?.id })}
                    >
                      {l10n('assistant.action.applyDraftPlanner')}
                    </Button>
                  </div>
                );
              })}
            </div>
          ))}
          {busy && (
            <p role="status" className="cyan">
              {l10n('assistant.text.consultingRecordedEvidence')}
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
            placeholder={l10n('assistant.placeholder.askQuestionAbout')}
            aria-label={l10n('assistant.accessible.aiQuestion')}
            maxLength={4000}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!ready || busy || !question.trim()}
            aria-label={l10n('assistant.accessible.sendAiQuestion')}
          >
            <ArrowUp size={18} />
          </Button>
        </form>
        <p className="subtle">{l10n('assistant.message.sentOnlySubmit', { model })}</p>
      </Panel>
    </>
  );
}
