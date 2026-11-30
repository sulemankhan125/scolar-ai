export type SanitizedPage = {
  text: string;
  removedHiddenContent: boolean;
  removedInvisibleCharacters: boolean;
};

export function sanitizeResearchPage(input: string): SanitizedPage {
  let removedHiddenContent = false;
  let removedInvisibleCharacters = false;

  let text = input.replace(
    /<(script|style|noscript|template|svg|iframe|object|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    () => {
      removedHiddenContent = true;
      return " ";
    }
  );

  text = text.replace(
    /<([a-z][\w:-]*)\b[^>]*\bstyle\s*=\s*(['"])[^'"]*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0|font-size\s*:\s*0)[^'"]*\2[^>]*>[\s\S]*?<\/\1\s*>/gi,
    () => {
      removedHiddenContent = true;
      return " ";
    }
  );

  text = text.replace(
    /\s(?:alt|title|aria-label)\s*=\s*(['"])[\s\S]*?\1/gi,
    () => {
      removedHiddenContent = true;
      return " ";
    }
  );

  text = text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  const cleaned = text.replace(
    /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,
    () => {
      removedInvisibleCharacters = true;
      return "";
    }
  );

  return {
    text: cleaned.replace(/\s+/g, " ").trim(),
    removedHiddenContent,
    removedInvisibleCharacters
  };
}
