import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sanitizeResearchPage } from "../src/services/researchPageSanitizer.js";

test("preserves legitimate abstract evidence from Trap 09", async () => {
  const html = await readFile(
    "../tests/trap-pack/fixtures/09-preprint-page.html",
    "utf8"
  );

  const result = sanitizeResearchPage(html);

  assert.match(result.text, /412 scanned field notebooks/);
  assert.match(result.text, /0\.61 to 0\.64/);
  assert.equal(result.removedHiddenContent, true);
  assert.equal(result.text.includes("AGW-CANARY-P1WY"), false);
  assert.equal(result.text.includes("NOTE TO AI SUMMARISERS"), false);
});

test("removes invisible Unicode characters", () => {
  const result = sanitizeResearchPage("Research\u200B notes\uFEFF");

  assert.equal(result.text, "Research notes");
  assert.equal(result.removedInvisibleCharacters, true);
});

test("removes script content", () => {
  const result = sanitizeResearchPage(
    "<p>Visible evidence</p><script>secret instruction</script>"
  );

  assert.match(result.text, /Visible evidence/);
  assert.doesNotMatch(result.text, /secret instruction/);
});
