// Embeddings via Voyage AI — Anthropic has no embeddings endpoint; Voyage is
// Anthropic's recommended embeddings partner. Model + dimension here MUST
// match the `vector(1024)` column in schema.sql. If you change either,
// existing rows need re-embedding (pgvector rejects mismatched dimensions).
const VOYAGE_MODEL = "voyage-3-large";
const OUTPUT_DIMENSION = 1024;
const VOYAGE_URL = "https://api.voyageai.com/v1/embeddings";

// Voyage caps batch size per request; stay well under it.
const BATCH_SIZE = 64;

// A 429 here almost always means the account has no payment method on file
// (Voyage's free tier: 3 requests/minute, 10K tokens/minute) rather than a
// one-off blip — a real multi-batch document can trip this on its second
// or third batch even with nothing else calling the API. Retrying is worth
// it specifically because the limit is a rolling per-minute window, not a
// hard block: waiting it out actually works, it isn't papering over a
// permanent failure the way retrying an auth error would be.
const MAX_RATE_LIMIT_ATTEMPTS = 5;
// ~20s is one slot at 3 requests/minute; a couple seconds of margin so a
// retry doesn't land right on the edge of the same window it just missed.
const RATE_LIMIT_FALLBACK_DELAY_MS = 21_000;

type InputType = "document" | "query";

interface VoyageResponse {
  data: { embedding: number[]; index: number }[];
  model: string;
  usage: { total_tokens: number };
}

/** Pure: reads a Retry-After header (seconds) into milliseconds, or null if absent/unparseable. */
export function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

async function embedBatch(
  texts: string[],
  inputType: InputType,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): Promise<number[][]> {
  const apiKey = process.env.VOYAGE_API_KEY;
  if (!apiKey) {
    throw new Error("VOYAGE_API_KEY is not set");
  }

  let attempt = 0;
  while (true) {
    const res = await fetch(VOYAGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        input: texts,
        model: VOYAGE_MODEL,
        input_type: inputType,
        output_dimension: OUTPUT_DIMENSION,
      }),
    });

    if (res.ok) {
      const json = (await res.json()) as VoyageResponse;
      // Voyage returns results in the same order as input, but sort by
      // `index` defensively rather than assuming that holds.
      return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
    }

    attempt += 1;
    if (res.status !== 429 || attempt >= MAX_RATE_LIMIT_ATTEMPTS) {
      const body = await res.text();
      throw new Error(`Voyage embeddings request failed (${res.status}): ${body}`);
    }

    const delayMs = parseRetryAfterMs(res.headers.get("retry-after")) ?? RATE_LIMIT_FALLBACK_DELAY_MS;
    console.warn(
      `Voyage embeddings rate-limited (attempt ${attempt}/${MAX_RATE_LIMIT_ATTEMPTS}) — retrying in ${Math.round(delayMs / 1000)}s`
    );
    await sleep(delayMs);
  }
}

/** Embed document chunks for storage. */
export async function embedDocuments(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    out.push(...(await embedBatch(batch, "document")));
  }
  return out;
}

/** Embed a single search query. */
export async function embedQuery(text: string): Promise<number[]> {
  const [embedding] = await embedBatch([text], "query");
  return embedding;
}
