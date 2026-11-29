
export interface GeminiRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  wait?: (milliseconds: number) => Promise<void>;
}

export function isRetryableGeminiError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const value = error as {
    status?: number | string;
    code?: number | string;
    message?: string;
    error?: {
      status?: string | number;
      code?: number | string;
      message?: string;
    };
  };

  const status = Number(
    value.status ?? value.code ?? value.error?.status ?? value.error?.code
  );

  const message = [
    value.message,
    value.error?.message,
    value.error?.status
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return (
    [408, 429, 500, 502, 503, 504].includes(status) ||
    /resource_exhausted|unavailable|overloaded|high demand|rate limit|temporarily unavailable/.test(
      message
    )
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
