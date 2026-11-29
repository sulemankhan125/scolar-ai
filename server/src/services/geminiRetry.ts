export interface GeminiRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  wait?: (milliseconds: number) => Promise<void>;
}

type ErrorRecord = Record<string, unknown>;

function asRecord(value: unknown): ErrorRecord | undefined {
  return value && typeof value === "object"
    ? value as ErrorRecord
    : undefined;
}

function numericStatus(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 100 && parsed <= 599
    ? parsed
    : undefined;
}

export function getGeminiErrorStatus(error: unknown): number | undefined {
  const value = asRecord(error);
  const nested = asRecord(value?.error);
  const response = asRecord(value?.response);
  const candidates = [
    value?.status,
    value?.statusCode,
    value?.code,
    nested?.status,
    nested?.statusCode,
    nested?.code,
    response?.status
  ];

  for (const candidate of candidates) {
    const status = numericStatus(candidate);
    if (status) return status;
  }

  return undefined;
}

function errorText(error: unknown): string {
  const value = asRecord(error);
  const nested = asRecord(value?.error);
  const cause = asRecord(value?.cause);

  return [
    value?.message,
    value?.status,
    value?.code,
    nested?.message,
    nested?.status,
    cause?.message,
    cause?.code
  ].filter(item => typeof item === "string" || typeof item === "number")
    .join(" ")
    .toLowerCase();
}

export function isRetryableGeminiError(error: unknown): boolean {
  const status = getGeminiErrorStatus(error);
  if (status !== undefined) {
    return [408, 425, 429, 500, 502, 503, 504].includes(status);
  }

  return /econnreset|etimedout|eai_again|socket hang up|network error|fetch failed|temporarily unavailable|service unavailable|resource_exhausted|overloaded|high demand|rate limit/.test(
    errorText(error)
  );
}

const defaultWait = (milliseconds: number) =>
  new Promise<void>(resolve => setTimeout(resolve, milliseconds));

export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  options: GeminiRetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    baseDelayMs = 1000,
    maxDelayMs = 8000,
    wait = defaultWait
  } = options;

  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryableGeminiError(error) || attempt >= maxRetries) {
        throw error;
      }

      const delay = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs);
      await wait(delay);
    }
  }
}
