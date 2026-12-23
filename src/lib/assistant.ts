import { command } from './bridge';
import type { AiModel } from './generated/AiModel';

/** The AI assistant: its answer, and any build or plan proposals it attached (checked before use). */
export type AssistantAnswer = { text: string; proposals?: unknown[]; partialReports?: boolean };

/** Asks the assistant about the commander's data; the backend supplies the tools and the stored API key. */
export const askAssistant = (question: string, model: AiModel, commanderId?: string) =>
  command<AssistantAnswer>('ask_ai', { question, model, commanderId });
/** Stores the API key in the system credential store; an empty key removes it. */
export const setAssistantKey = (key: string) => command<void>('set_api_key', { key });
/** Whether an API key is in the system credential store. */
export const assistantKeyConfigured = () => command<boolean>('api_key_configured');
