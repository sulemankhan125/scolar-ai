import test from "node:test";
import assert from "node:assert/strict";

async function retry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
  delay = async () => {}
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const value = error as {
        status?: number;
        code?: number;
        message?: string;
      };

      const retryable =
        [408, 429, 500, 502, 503, 504].includes(
          Number(value.status ?? value.code)
        ) ||
        /unavailable|overloaded|rate limit/i.test(value.message ?? "");

      if (!retryable || attempt >= maxRetries) {
        throw error;
      }

      await delay();
    }
  }
}

test("recovers after temporary Gemini 503 failures", async () => {
  let calls = 0;

  const result = await retry(async () => {
    calls++;

    if (calls < 3) {
      throw Object.assign(new Error("Service unavailable"), {
        status: 503
      });
    }

    return "analysis completed";
  });

  assert.equal(result, "analysis completed");
  assert.equal(calls, 3);
});

test("stops after retry limit", async () => {
  let calls = 0;

  await assert.rejects(
    retry(async () => {
      calls++;

      throw Object.assign(new Error("Service unavailable"), {
        status: 503
      });
    }),
    /Service unavailable/
  );

  assert.equal(calls, 4);
});

test("does not retry non-retryable errors", async () => {
  let calls = 0;

  await assert.rejects(
    retry(async () => {
      calls++;
      throw Object.assign(new Error("Invalid request"), {
        status: 400
      });
    }),
    /Invalid request/
  );

  assert.equal(calls, 1);
});