import { z } from "zod";
import { RfdClient } from "../rfd/client.js";
import { MonitorStore } from "../storage/monitors.js";
import { SORT_KEYS, type DealSearchParams, type RfdTopic, type SortKey } from "../rfd/types.js";

export const monitorSearchSchema = {
  name: z.string().min(1).describe("Name for this saved RFD search monitor"),
  query: z
    .string()
    .default("")
    .describe("Text or /regular expression/ filter matched against deal titles and retailer names"),
  filters: z
    .array(z.string())
    .optional()
    .describe("Additional filters; every filter must match"),
  dealer: z.string().optional().describe("Retailer/dealer name filter"),
  min_score: z.number().optional().describe("Minimum community score"),
  max_score: z.number().optional().describe("Maximum community score"),
  sort: z.enum(SORT_KEYS).default("score").describe("Sort order used when checking the monitor"),
};

export const checkMonitorsSchema = {
  monitor_name: z
    .string()
    .optional()
    .describe("Check one monitor by name, or omit to check all monitors"),
};

export const deleteMonitorSchema = {
  name: z.string().min(1).describe("Name of the monitor to delete"),
};

export const listMonitorsSchema = {};

interface MonitorSearchArgs {
  name: string;
  query: string;
  filters?: string[];
  dealer?: string;
  min_score?: number;
  max_score?: number;
  sort: SortKey;
}

export function createMonitorSearchHandler(store: MonitorStore) {
  return async (args: MonitorSearchArgs) => {
    try {
      const params: DealSearchParams = {
        query: args.query,
        filters: args.filters,
        dealer: args.dealer,
        minScore: args.min_score,
        maxScore: args.max_score,
        sort: args.sort,
        limit: 100,
      };
      const monitor = store.add(args.name, params);

      return {
        content: [{
          type: "text" as const,
          text: [
            "Monitor " + JSON.stringify(monitor.name) + " saved.",
            "ID: " + monitor.id,
            "Search: " + searchDescription(params),
            "Use check_monitors to look for new RFD deals.",
          ].join("\n"),
        }],
      };
    } catch (error) {
      return {
        content: [{ type: "text" as const, text: "Error saving monitor: " + errorMessage(error) }],
        isError: true,
      };
    }
  };
}

export function createCheckMonitorsHandler(client: RfdClient, store: MonitorStore) {
  return async (args: { monitor_name?: string }) => {
    try {
      const monitors = args.monitor_name
        ? [store.get(args.monitor_name.trim())].filter((monitor): monitor is NonNullable<typeof monitor> => Boolean(monitor))
        : store.list();

      if (monitors.length === 0) {
        return {
          content: [{
            type: "text" as const,
            text: args.monitor_name
              ? "Monitor " + JSON.stringify(args.monitor_name) + " was not found."
              : "No monitors saved. Use monitor_search to create one.",
          }],
        };
      }

      const results: string[] = [];
      for (const monitor of monitors) {
        const deals = await client.searchDeals(monitor.params);
        const seenIds = new Set(monitor.seenIds ?? []);
        const newDeals = deals.filter((deal) => !seenIds.has(String(deal.topic_id)));
        store.updateSeenIds(monitor.name, newDeals.map((deal) => String(deal.topic_id)));

        if (newDeals.length === 0) {
          results.push("### " + monitor.name + " — no new deals");
          continue;
        }

        results.push(
          "### 🔔 " + monitor.name + " — " + newDeals.length + " new deal(s)\n\n" +
          newDeals.map((deal, index) => formatDeal(deal, client, index)).join("\n\n")
        );
      }

      return { content: [{ type: "text" as const, text: results.join("\n\n---\n\n") }] };
    } catch (error) {
      return {
        content: [{ type: "text" as const, text: "Error checking monitors: " + errorMessage(error) }],
        isError: true,
      };
    }
  };
}

export function createDeleteMonitorHandler(store: MonitorStore) {
  return async (args: { name: string }) => ({
    content: [{
      type: "text" as const,
      text: store.delete(args.name.trim())
        ? "Monitor " + JSON.stringify(args.name) + " deleted."
        : "Monitor " + JSON.stringify(args.name) + " was not found.",
    }],
  });
}

export function createListMonitorsHandler(store: MonitorStore) {
  return async () => {
    const monitors = store.list();
    if (monitors.length === 0) {
      return {
        content: [{ type: "text" as const, text: "No monitors saved. Use monitor_search to create one." }],
      };
    }

    const list = monitors.map((monitor) => [
      "- **" + monitor.name + "** — " + searchDescription(monitor.params),
      "  Created: " + monitor.createdAt + " | Last checked: " + (monitor.lastChecked ?? "never"),
      "  Seen: " + (monitor.seenIds?.length ?? 0) + " deal IDs",
    ].join("\n"));

    return { content: [{ type: "text" as const, text: "## Saved RFD Monitors\n\n" + list.join("\n\n") }] };
  };
}

function formatDeal(deal: RfdTopic, client: RfdClient, index: number): string {
  const offer = deal.Offer?.url ? "\n     Offer: " + deal.Offer.url : "";
  return [
    "  " + (index + 1) + ". **" + deal.title + "** — score " + (deal.score ?? 0),
    "     Posted: " + (deal.post_time ?? "unknown") + " | Retailer: " + (deal.Offer?.dealer_name ?? "unknown"),
    "     Thread: " + client.threadUrl(deal) + offer,
  ].join("\n");
}

function searchDescription(params: DealSearchParams): string {
  const filters = [params.query, ...(params.filters ?? [])].filter((value) => value?.trim());
  const parts = [filters.length > 0 ? JSON.stringify(filters.join(" + ")) : "all deals"];
  if (params.dealer) parts.push("dealer=" + JSON.stringify(params.dealer));
  if (params.minScore !== undefined) parts.push("min score=" + params.minScore);
  if (params.maxScore !== undefined) parts.push("max score=" + params.maxScore);
  parts.push("sort=" + params.sort);
  return parts.join(", ");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
