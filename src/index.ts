#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { RfdClient } from "./rfd/client.js";
import { MonitorStore } from "./storage/monitors.js";
import { getDealSchema, createDealHandler } from "./tools/deal.js";
import { searchDealsSchema, createSearchHandler } from "./tools/search.js";
import {
  checkMonitorsSchema,
  createCheckMonitorsHandler,
  createDeleteMonitorHandler,
  createListMonitorsHandler,
  createMonitorSearchHandler,
  deleteMonitorSchema,
  listMonitorsSchema,
  monitorSearchSchema,
} from "./tools/monitor.js";

const client = new RfdClient({
  topicsUrl: process.env.RFD_TOPICS_URL,
  topicsFile: process.env.RFD_TOPICS_FILE,
  forumBaseUrl: process.env.RFD_FORUM_BASE_URL,
  cacheTtlMs: parsePositiveInteger(process.env.RFD_MCP_CACHE_TTL_MS, 30_000),
});
const monitorStore = new MonitorStore();

const server = new McpServer({
  name: "rfd-mcp",
  version: "1.0.0",
});

server.tool(
  "search_deals",
  "Search cached RedFlagDeals topics by text, retailer, score, and sort order",
  searchDealsSchema,
  createSearchHandler(client),
);

server.tool(
  "get_deal",
  "Get the complete cached topic data for a RedFlagDeals deal",
  getDealSchema,
  createDealHandler(client),
);

server.tool(
  "monitor_search",
  "Save an RFD search to track newly appearing deals",
  monitorSearchSchema,
  createMonitorSearchHandler(monitorStore),
);

server.tool(
  "check_monitors",
  "Check saved RFD searches and return only unseen deals",
  checkMonitorsSchema,
  createCheckMonitorsHandler(client, monitorStore),
);

server.tool(
  "delete_monitor",
  "Delete a saved RFD search monitor",
  deleteMonitorSchema,
  createDeleteMonitorHandler(monitorStore),
);

server.tool(
  "list_monitors",
  "List all saved RFD search monitors",
  listMonitorsSchema,
  createListMonitorsHandler(monitorStore),
);

await server.connect(new StdioServerTransport());

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
