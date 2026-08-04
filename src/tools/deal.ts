import { z } from "zod";
import { RfdClient } from "../rfd/client.js";

export const getDealSchema = {
  topic_id: z.string().describe("RedFlagDeals topic ID"),
};

export interface GetDealArgs {
  topic_id: string;
}

export function createDealHandler(client: RfdClient) {
  return async (args: GetDealArgs) => {
    try {
      const deal = await client.getDeal(args.topic_id);

      if (!deal) {
        return {
          content: [{
            type: "text" as const,
            text: "RFD deal " + JSON.stringify(args.topic_id) + " was not found in the cached topics feed.",
          }],
        };
      }

      const dealer = deal.Offer?.dealer_name ? "**Retailer:** " + deal.Offer.dealer_name : null;
      const offer = deal.Offer?.url ? "**Direct offer:** " + deal.Offer.url : null;
      const details = [
        "# " + deal.title,
        "",
        "**Topic ID:** " + deal.topic_id,
        "**Score:** " + (deal.score ?? 0),
        dealer,
        "**Posted:** " + (deal.post_time ?? "unknown"),
        "**Last reply:** " + (deal.last_post_time ?? "unknown"),
        "**Replies:** " + (deal.total_replies ?? 0),
        "**Views:** " + (deal.total_views ?? 0),
        "",
        "**Thread:** " + client.threadUrl(deal),
        offer,
        "",
        "Cached topic data:\n" + JSON.stringify(deal, null, 2),
      ].filter((part): part is string => Boolean(part));

      return { content: [{ type: "text" as const, text: details.join("\n") }] };
    } catch (error) {
      return {
        content: [{
          type: "text" as const,
          text: "Error fetching RFD deal: " + errorMessage(error),
        }],
        isError: true,
      };
    }
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
