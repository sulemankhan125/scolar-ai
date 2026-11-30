
import { XMLParser } from "fast-xml-parser";
import { Keenable } from "keenable";
import { env } from "../config/env.js";
import { sanitizeResearchPage } from "./researchPageSanitizer.js";

export interface ResearchPaper {
  title: string;
  abstract: string | null;
  doi: string | null;
  arxivId: string | null;
  authors: string[];
  publicationDate: string | null;
  year: number | null;
  venue: string | null;
  source: "crossref" | "openalex" | "arxiv";
  sourceUrl: string | null;
  pdfUrl: string | null;
  isOpenAccess: boolean;
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

const timeout = 15_000;
const KEENABLE_TIMEOUT_MS = 25_000;

type KeenablePage = {
  url?: string;
  title?: string;
  content?: string;
  error?: { message?: string; code?: string } | string;
};

type KeenableClient = {
  search: (query: string) => Promise<unknown>;
  fetch: (url: string) => Promise<unknown>;
};

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operation: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${operation} timed out after ${timeoutMs}ms.`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function getKeenable(): KeenableClient {
  const apiKey = env.KEENABLE_API_KEY?.trim();

  if (apiKey && !/^[\x21-\x7E]+$/.test(apiKey)) {
    throw new Error(
      "Keenable API key contains invalid non-ASCII or whitespace characters. Re-copy the key into KEENABLE_API_KEY without quotes, spaces or placeholder characters."
    );
  }

  const client = apiKey
    ? new Keenable({ apiKey })
    : new Keenable();

  return client as unknown as KeenableClient;
}

function describeKeenableError(error: unknown): string {
  const message = error instanceof Error
    ? error.message
    : String(error);

  if (
    /ByteString|character at index|greater than 255/i.test(message)
  ) {
    return "Keenable request contains a non-ASCII header value. Verify KEENABLE_API_KEY has been copied correctly and contains no ellipsis, smart quotes or hidden characters.";
  }

  if (/timed out/i.test(message)) {
    return message;
  }

  return `Keenable request failed: ${message.slice(0, 500)}`;
}

async function getJson(url: string): Promise<any> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "SCOLAR-AI/1.0 (research assistant)"
    },
    signal: AbortSignal.timeout(timeout)
  });

  if (!response.ok) {
    throw new Error(
      `Source request failed (${response.status}): ${url}`
    );
  }

  return response.json();
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;

  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim() || null;
}

function yearFromDate(value: string | null): number | null {
  if (!value) return null;

  const year = Number(value.slice(0, 4));

  return Number.isFinite(year) && year > 1800
    ? year
    : null;
}

function normalizeDoi(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  return value
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .toLowerCase();
}

function crossrefDate(item: any): string | null {
  const parts =
    item.published?.["date-parts"]?.[0] ??
    item["published-print"]?.["date-parts"]?.[0] ??
    item.created?.["date-parts"]?.[0];

  if (!Array.isArray(parts) || !parts[0]) return null;

  const [year, month = 1, day = 1] = parts;

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export async function searchCrossref(
  query: string
): Promise<ResearchPaper[]> {
  const params = new URLSearchParams({
    query,
    rows: "10",
    select: "DOI,title,author,published,published-print,created,container-title,URL,abstract,type"
  });

  if (env.CROSSREF_MAILTO) {
    params.set("mailto", env.CROSSREF_MAILTO);
  }

  const data = await getJson(
    `https://api.crossref.org/works?${params}`
  );

  const items: any[] = data.message?.items ?? [];

  return items.map((item): ResearchPaper => {
    const title = item.title?.[0] ?? "Untitled paper";
    const date = crossrefDate(item);

    return {
      title: String(title),
      abstract: cleanText(item.abstract),
      doi: normalizeDoi(item.DOI),
      arxivId: null,
      authors: (item.author ?? [])
        .map((author: any) =>
          [author.given, author.family]
            .filter(Boolean)
            .join(" ")
        )
        .filter(Boolean),
      publicationDate: date,
      year: yearFromDate(date),
      venue: item["container-title"]?.[0] ?? null,
      source: "crossref",
      sourceUrl: item.URL ?? null,
      pdfUrl: null,
      isOpenAccess: false
    };
  });
}

export async function searchOpenAlex(
  query: string
): Promise<ResearchPaper[]> {
  const params = new URLSearchParams({
    search: query,
    "per-page": "10",
    select: "id,doi,title,publication_date,publication_year,authorships,primary_location,open_access,biblio"
  });

  if (env.OPENALEX_API_KEY) {
    params.set("api_key", env.OPENALEX_API_KEY);
  }

  const data = await getJson(
    `https://api.openalex.org/works?${params}`
  );

  const items: any[] = data.results ?? [];

  return items.map((item): ResearchPaper => {
    const location =
      item.primary_location?.landing_page_url ?? null;

    const oaUrl = item.open_access?.oa_url ?? null;

    return {
      title: item.title ?? "Untitled paper",
      abstract: null,
      doi: normalizeDoi(item.doi),
      arxivId: null,
      authors: (item.authorships ?? [])
        .map((author: any) => author.author?.display_name)
        .filter(Boolean),
      publicationDate: item.publication_date ?? null,
      year: item.publication_year ?? null,
      venue: item.primary_location?.source?.display_name ?? null,
      source: "openalex",
      sourceUrl: location,
      pdfUrl: oaUrl,
      isOpenAccess: Boolean(item.open_access?.is_oa)
    };
  });
}

export async function searchArxiv(
  query: string
): Promise<ResearchPaper[]> {
  const params = new URLSearchParams({
    search_query: `all:${query}`,
    start: "0",
    max_results: "10",
    sortBy: "relevance",
    sortOrder: "descending"
  });

  const response = await fetch(
    `https://export.arxiv.org/api/query?${params}`,
    {
      headers: {
        "User-Agent": "SCOLAR-AI/1.0 research assistant"
      },
      signal: AbortSignal.timeout(timeout)
    }
  );

  if (!response.ok) {
    throw new Error(
      `arXiv request failed: ${response.status}`
    );
  }

  const xml = await response.text();

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_"
  });

  const parsed = parser.parse(xml);
  const rawEntries = parsed.feed?.entry;

  const entries = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries
      ? [rawEntries]
      : [];

  return entries.map((entry: any): ResearchPaper => {
    const idUrl = String(entry.id ?? "");

    const arxivId =
      idUrl.split("/abs/")[1]?.replace(/v\d+$/, "") ?? null;

    const links = Array.isArray(entry.link)
      ? entry.link
      : entry.link
        ? [entry.link]
        : [];

    const pdf = links.find(
      (link: any) =>
        link["@_title"] === "pdf" ||
        link["@_type"] === "application/pdf"
    );

    const authors = Array.isArray(entry.author)
      ? entry.author
          .map((author: any) => author.name)
          .filter(Boolean)
      : entry.author?.name
        ? [entry.author.name]
        : [];

    const published = String(entry.published ?? "").slice(0, 10);

    return {
      title: cleanText(entry.title) ?? "Untitled paper",
      abstract: cleanText(entry.summary),
      doi: null,
      arxivId,
      authors,
      publicationDate: published || null,
      year: yearFromDate(published || null),
      venue: "arXiv",
      source: "arxiv",
      sourceUrl: idUrl || null,
      pdfUrl:
        pdf?.["@_href"] ??
        (arxivId
          ? `https://arxiv.org/pdf/${arxivId}`
          : null),
      isOpenAccess: true
    };
  });
}

async function searchKeenable(
  query: string
): Promise<unknown> {
  const client = getKeenable();

  try {
    return await withTimeout(
      client.search(query),
      KEENABLE_TIMEOUT_MS,
      "Keenable search"
    );
  } catch (error) {
    throw new Error(describeKeenableError(error), {
      cause: error
    });
  }
}

export async function searchWeb(
  query: string
): Promise<WebSearchResult[]> {
  const raw = await searchKeenable(query);
  const data = raw as any;

  const results = Array.isArray(data)
    ? data
    : data?.results ?? [];

  return results
    .map((item: any) => ({
      title: String(item.title ?? "Untitled result"),
      url: String(item.url ?? ""),
      snippet: String(item.snippet ?? item.description ?? "")
    }))
    .filter((item: WebSearchResult) =>
      item.url.startsWith("http")
    );
}

export async function extractWebPages(
  urls: string[]
): Promise<Array<{
  url: string;
  requestedUrl: string;
  title: string;
  content: string;
  removedHiddenContent: boolean;
  removedInvisibleCharacters: boolean;
  error?: string;
}>> {
  const safeUrls = [...new Set(urls)]
    .filter(url => {
      try {
        const parsed = new URL(url);

        return (
          (parsed.protocol === "https:" ||
            parsed.protocol === "http:") &&
          !parsed.username &&
          !parsed.password
        );
      } catch {
        return false;
      }
    })
    .slice(0, 5);

  const client = getKeenable();

  const results = await Promise.allSettled(
    safeUrls.map(url =>
      withTimeout(
        client.fetch(url),
        KEENABLE_TIMEOUT_MS,
        `Keenable extraction for ${url}`
      )
    )
  );

  return results.map((result, index) => {
    const requestedUrl = safeUrls[index];

    if (result.status === "rejected") {
      return {
        url: requestedUrl,
        requestedUrl,
        title: requestedUrl,
        content: "",
        removedHiddenContent: false,
        removedInvisibleCharacters: false,
        error: describeKeenableError(result.reason)
      };
    }

    const page = result.value as KeenablePage;

    const pageError =
      typeof page?.error === "string"
        ? page.error
        : page?.error?.message;

    const sanitized = sanitizeResearchPage(
      typeof page?.content === "string"
        ? page.content.slice(0, 12000)
        : ""
    );

    return {
      url:
        typeof page?.url === "string"
          ? page.url
          : requestedUrl,
      requestedUrl,
      title:
        typeof page?.title === "string"
          ? page.title
          : requestedUrl,
      content: sanitized.text,
      removedHiddenContent: sanitized.removedHiddenContent,
      removedInvisibleCharacters:
        sanitized.removedInvisibleCharacters,
      ...(pageError ? { error: pageError } : {})
    };
  });
}

export async function discoverPapers(query: string) {
  const sources = await Promise.allSettled([
    searchCrossref(query),
    searchOpenAlex(query),
    searchArxiv(query)
  ]);

  const papers: ResearchPaper[] = [];
  const errors: string[] = [];

  for (const result of sources) {
    if (result.status === "fulfilled") {
      papers.push(...result.value);
    } else {
      errors.push(
        result.reason instanceof Error
          ? result.reason.message
          : "Unknown source error"
      );
    }
  }

  const seen = new Set<string>();

  const unique = papers.filter(paper => {
    const key = paper.doi
      ? `doi:${paper.doi}`
      : paper.arxivId
        ? `arxiv:${paper.arxivId}`
        : `title:${paper.title.toLowerCase().replace(/[^a-z0-9]/g, "")}`;

    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });

  return {
    papers: unique,
    sourcesChecked: ["crossref", "openalex", "arxiv"],
    sourceErrors: errors
  };
}
