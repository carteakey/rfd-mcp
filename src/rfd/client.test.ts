import { describe, expect, it, vi } from "vitest";
import { RfdClient, normalizeTopics } from "./client.js";

function topic(overrides: Record<string, unknown> = {}) {
  return {
    topic_id: 1,
    forum_id: 9,
    title: "SSD sale",
    total_views: 100,
    total_replies: 10,
    web_path: "/ssd-sale-1/",
    post_time: "2026-08-01T12:00:00Z",
    last_post_time: "2026-08-02T12:00:00Z",
    votes: { total_up: 9, total_down: 1 },
    offer: { dealer_name: "Example Store", url: "https://example.test/ssd" },
    score: 8,
    ...overrides,
  };
}

describe("RfdClient", () => {
  it("normalizes the cached topic shape and searches with frontend-style filters", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      topic({ topic_id: 1, title: "SSD sale", score: 8 }),
      topic({ topic_id: 2, title: "Laptop sale", score: 15, offer: { dealer_name: "Other Store" } }),
      topic({ topic_id: 3, title: "SSD clearance", score: 3, offer: { dealer_name: "Example Store" } }),
    ])));
    const client = new RfdClient({ fetchImpl, cacheTtlMs: 60_000 });

    const deals = await client.searchDeals({
      query: "/ssd/i",
      filters: ["Example"],
      minScore: 5,
      sort: "score",
      limit: 20,
    });

    expect(deals.map((deal) => deal.topic_id)).toEqual([1]);
    expect(deals[0].Votes).toEqual({ total_up: 9, total_down: 1 });
    expect(deals[0].votes).toBeUndefined();
    expect(deals[0].Offer?.dealer_name).toBe("Example Store");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("supports RFD sorting and detail lookup", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      topic({ topic_id: 1, title: "B", score: 2, total_views: 5 }),
      topic({ topic_id: 2, title: "A", score: 9, total_views: 20, web_path: "/a/" }),
    ])));
    const client = new RfdClient({ fetchImpl, forumBaseUrl: "https://forums.example.test" });

    const sorted = await client.searchDeals({ query: "", sort: "title", limit: 20 });
    expect(sorted.map((deal) => deal.title)).toEqual(["A", "B"]);

    await expect(client.getDeal("2")).resolves.toEqual(expect.objectContaining({ topic_id: 2 }));
    expect(client.threadUrl(sorted[0])).toBe("https://forums.example.test/a/");
  });

  it("rejects non-array topic payloads", () => {
    expect(() => normalizeTopics({ topics: [] })).toThrow("must be an array");
  });
});
