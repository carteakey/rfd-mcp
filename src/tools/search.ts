import { z } from "zod";
import { RfdClient } from "../rfd/client.js";
import { SORT_KEYS, type SortKey } from "../rfd/types.js";

export const searchDealsSchema = {
  query: z
    .string()
    .default("")
    .describe("Text or /regular expression/ filter matched against deal titles and retailer names"),
  filters: z
    .array(z.string())
    .optional()
    .describe("Additional filters; every filter must match, like the RFD frontend's filter chips"),
  dealer: z
    .string()
    .optional()
    .describe("Retailer/dealer name filter"),
  min_score: z
    .number()
    .optional()
    .describe("Minimum community score"),
  max_score: z
    .number()
    .optional()
    .describe("Maximum community score"),
  sort: z
    .enum(SORT_KEYS)
    .default("score")
    .describe("Sort order: score, title, post_time, thread_start, replies, or views"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of results (default: 20)"),
};

export interface SearchDealsArgs {
  query: string;
  filters?: string[];
  dealer?: string;
  min_score?: number;
  max_score?: number;
  sort: SortKey;
  limit: number;
}

export function createSearchHandler(client: RfdClient) {
  return async (args: SearchDealsArgs) => {
    try {
      const deals = await client.searchDeals({
        query: args.query,
        filters: args.filters,
        dealer: args.dealer,
        minScore: args.min_score,
        maxScore: args.max_score,
        sort: args.sort,
        limit: args.limit,
      });

      if (deals.length === 0) {
        return {
          content: [{ type: "text" as const, text: noResultsMessage(args) }],
        };
      }

      const lines = deals.map((deal, index) => {
        const dealer = deal.Offer?.dealer_name ? " — " + deal.Offer.dealer_name : "";
        const offer = deal.Offer?.url ? "\n   Offer: " + deal.Offer.url : "";
        return [
          (index + 1) + ". **" + deal.title + "**" + dealer,
          "   Score: " + String(deal.score ?? 0) + " | Replies: " + String(deal.total_replies ?? 0) + " | Views: " + String(deal.total_views ?? 0),
          "   Posted: " + (deal.post_time ?? "unknown") + " | Last reply: " + (deal.last_post_time ?? "unknown"),
          "   Thread: " + client.threadUrl(deal) + offer,
        ].join("\n");
      });

      return {
        content: [{
          type: "text" as const,
          text: "Found " + deals.length + " RFD deal(s):\n\n" + lines.join("\n\n"),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text" as const,
          text: "Error searching RFD deals: " + errorMessage(error),
        }],
        isError: true,
      };
    }
  };
}

function noResultsMessage(args: SearchDealsArgs): string {
  const query = args.query.trim() || "the supplied filters";
  return "No RFD deals found for " + JSON.stringify(query) + ".";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
