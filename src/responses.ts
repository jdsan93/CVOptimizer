import { EventSourceParserStream } from 'eventsource-parser/stream';
import { z } from 'zod';
import { AuthorizationError, chatGptResource } from './chatgpt-auth.ts';
import type { ProgressReporter } from './progress.ts';

export class MatchingError extends Error {}

export interface ResponsesClient {
  complete: (instructions: string, input: string) => Promise<string>;
}

const generationModel = 'gpt-6.2-sol';
const reasoningEffort = 'low';

const catalog = z.object({
  models: z.array(z.object({ slug: z.string().min(1), visibility: z.string() })),
});
const apiError = z.object({ code: z.string().optional() });
const streamEvent = z.object({
  type: z.string(),
  delta: z.string().optional(),
  code: z.string().optional(),
  response: z.object({ error: apiError.nullish() }).optional(),
});

function throwPlanUnavailable(code: string | undefined) {
  if (code === 'subscription_sharing_usage_limit_exceeded' || code === 'subscription_sharing_usage_unavailable') {
    throw new AuthorizationError('ChatGPT plan usage is unavailable for this request.');
  }
}

async function checkStatus(response: Response, operation: string) {
  if (response.ok) return;
  if (response.status === 401 || response.status === 403) {
    throw new AuthorizationError('ChatGPT did not authorize this model request.');
  }
  const body = await response.json().catch(() => undefined);
  const parsed = z.object({ error: apiError }).safeParse(body);
  if (parsed.success) throwPlanUnavailable(parsed.data.error.code);
  throw new MatchingError(`Could not ${operation} (HTTP ${response.status}).`);
}

async function completedText(response: Response): Promise<string> {
  if (!response.body) throw new MatchingError('The model response has no event stream.');
  const stream = response.body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream());

  const chunks: string[] = [];
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.data === '[DONE]') break;
      const event = streamEvent.parse(JSON.parse(value.data));
      throwPlanUnavailable(event.response?.error?.code ?? event.code);
      if (event.type === 'response.output_text.delta' && event.delta !== undefined) chunks.push(event.delta);
      if (event.type === 'response.completed') {
        const text = chunks.join('');
        if (!text.trim()) throw new MatchingError('The model response contained no selection.');
        return text;
      }
      if (['error', 'response.failed', 'response.incomplete'].includes(event.type)) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  throw new MatchingError('The model response ended before completion.');
}

export function createResponsesClient(
  accessToken: () => Promise<string>, request: typeof fetch = fetch, report?: ProgressReporter,
): ResponsesClient {
  return {
    async complete(instructions, input) {
      let operation = 'prepare ChatGPT authorization';
      try {
        const token = await accessToken();
        const authorization = { Authorization: `Bearer ${token}` };
        operation = 'look up eligible GPT models';
        report?.('Looking up GPT models available through your ChatGPT plan.');
        const models = await request(`${chatGptResource}/models`, {
          headers: authorization, redirect: 'error', signal: AbortSignal.timeout(30_000),
        });
        await checkStatus(models, operation);
        const { models: available } = catalog.parse(await models.json());
        const modelAvailable = available.some((entry) => entry.visibility === 'list' && entry.slug === generationModel);
        if (!modelAvailable) {
          throw new AuthorizationError('GPT-6.2 Sol is unavailable on this ChatGPT connection.');
        }

        operation = 'send the GPT matching request';
        report?.(`Sending one matching request to ${generationModel} at ${reasoningEffort} reasoning effort with the posting and career evidence.`);
        const response = await request(`${chatGptResource}/responses`, {
          method: 'POST',
          headers: { ...authorization, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          redirect: 'error',
          signal: AbortSignal.timeout(180_000),
          body: JSON.stringify({
            model: generationModel,
            reasoning: { effort: reasoningEffort },
            instructions,
            input: [{ role: 'user', content: input }],
            store: false,
            stream: true,
          }),
        });
        await checkStatus(response, operation);
        operation = 'read the streamed model response';
        report?.('Model request accepted. Waiting for the streamed response to finish.');
        return await completedText(response);
      } catch (error) {
        if (error instanceof AuthorizationError || error instanceof MatchingError) throw error;
        if (error instanceof DOMException && error.name === 'TimeoutError') {
          throw new MatchingError(`Timed out trying to ${operation}.`);
        }
        throw new MatchingError(`Could not ${operation}.`);
      }
    },
  };
}
