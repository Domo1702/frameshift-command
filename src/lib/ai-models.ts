import type { AiModel } from './generated/AiModel';

/** The OpenAI models offered in Settings, in display order; the first is the default (as in `ai.rs`). */
export const aiModels = ['gpt-6-luna', 'gpt-6.1-sol'] as const satisfies readonly AiModel[];
// Fails to compile when the backend offers a model this list does not show.
const everyModel: Exclude<AiModel, (typeof aiModels)[number]> extends never ? true : never = true;
void everyModel;

export const defaultAiModel: AiModel = aiModels[0];

/** A stored model choice, or the default when it is missing or no longer offered. */
export const aiModel = (stored: unknown): AiModel =>
  aiModels.find((model) => model === stored) ?? defaultAiModel;
