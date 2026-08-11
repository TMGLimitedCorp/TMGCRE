import { describe, expect, it } from "vitest";
import { parseRetryAfterMs } from "@/lib/embeddings";

describe("parseRetryAfterMs", () => {
  it("converts a numeric Retry-After header (seconds) to milliseconds", () => {
    expect(parseRetryAfterMs("20")).toBe(20_000);
    expect(parseRetryAfterMs("0")).toBe(0);
  });

  it("returns null for a missing header", () => {
    expect(parseRetryAfterMs(null)).toBeNull();
  });

  it("returns null for a non-numeric header rather than throwing", () => {
    expect(parseRetryAfterMs("Wed, 21 Oct 2026 07:28:00 GMT")).toBeNull();
    expect(parseRetryAfterMs("not-a-number")).toBeNull();
  });

  it("returns null for a negative value", () => {
    expect(parseRetryAfterMs("-5")).toBeNull();
  });
});
