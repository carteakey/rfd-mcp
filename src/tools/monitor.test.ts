import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RfdClient } from "../rfd/client.js";
import { MonitorStore } from "../storage/monitors.js";
import {
  createCheckMonitorsHandler,
  createMonitorSearchHandler,
} from "./monitor.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("monitor tools", () => {
  it("returns a new deal once and then suppresses it", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "rfd-mcp-tools-"));
    temporaryDirectories.push(directory);
    const store = new MonitorStore(path.join(directory, "monitors.json"));
    const client = new RfdClient({
      fetchImpl: async () => new Response(JSON.stringify([{
        topic_id: 42,
        title: "SSD deal",
        web_path: "/ssd-deal/",
        score: 12,
        post_time: "2026-08-01T12:00:00Z",
        Offer: { dealer_name: "Example Store", url: "https://example.test/ssd" },
      }])),
    });

    const save = createMonitorSearchHandler(store);
    await save({ name: "SSDs", query: "ssd", sort: "score" });

    const check = createCheckMonitorsHandler(client, store);
    const first = await check({});
    expect(textOf(first)).toContain("1 new deal(s)");
    expect(textOf(first)).toContain("SSD deal");

    const second = await check({});
    expect(textOf(second)).toContain("no new deals");
  });
});

function textOf(result: { content: Array<{ type: string; text?: string }> }): string {
  return result.content.map((block) => block.text ?? "").join("\n");
}
