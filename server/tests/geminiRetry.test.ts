/// <reference types="node" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  withGeminiRetry,
  isRetryableGeminiError
} from "../src/services/geminiRetry.js";

test("recovers after temporary Gemini 503 failures", async () => {
  let calls = 0;
  const delays: number[] = [];

  const result = await withGeminiRetry(
    async () => {
      calls++;

      if (calls < 3) {
        throw Object.assign(new Error("Service unavailable"), {
          status: 503
        });
      }

      return "analysis completed";
    },
    {
      wait: async ms => {
        delays.push(ms);
      }
    }
  );

  assert.equal(result, "analysis completed");
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1000, 2000]);
});

test("stops after three retries", async () => {
  let calls = 0;

  await assert.rejects(
    withGeminiRetry(
      async () => {
        calls++;
        throw Object.assign(new Error("Service unavailable"), {
          status: 503
        });
      },
      { wait: async () => {} }
    ),
    /Service unavailable/
  );

  assert.equal(calls, 4);
});

test("does not retry non-retryable errors", async () => {
  let calls = 0;

  await assert.rejects(
    withGeminiRetry(
      async () => {
        calls++;
        throw Object.assign(new Error("Invalid request"), {
          status: 400
        });
      },
      { wait: async () => {} }
    ),
    /Invalid request/
  );

  assert.equal(calls, 1);
});

test("recognizes nested Gemini 503 errors", () => {
  assert.equal(
    isRetryableGeminiError({
      error: { status: "UNAVAILABLE", message: "High demand" }
    }),
    true
  );
});

test("does not retry unrelated errors", () => {
  assert.equal(
    isRetryableGeminiError(new Error("Invalid input")),
    false
  );
});
