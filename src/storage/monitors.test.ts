import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MonitorStore } from "./monitors.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function createStore() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "rfd-mcp-"));
  temporaryDirectories.push(directory);
  return new MonitorStore(path.join(directory, "nested", "monitors.json"));
}

describe("MonitorStore", () => {
  it("persists monitors and seen IDs", async () => {
    const store = await createStore();
    const monitor = store.add("SSDs", {
      query: "ssd",
      sort: "score",
      limit: 100,
    });

    expect(monitor.id).toEqual(expect.any(String));
    expect(store.list()).toHaveLength(1);
    expect(() => store.add("SSDs", { query: "other", sort: "score", limit: 100 })).toThrow("already exists");

    store.updateSeenIds("SSDs", ["1", "2", "2"]);
    const reloaded = new MonitorStore(store.filePath);
    expect(reloaded.get("SSDs")?.seenIds).toEqual(["1", "2"]);
    expect(reloaded.get("SSDs")?.lastChecked).toEqual(expect.any(String));

    const saved = await readFile(store.filePath, "utf8");
    expect(saved).toContain('"name": "SSDs"');
  });

  it("deletes only the requested monitor", async () => {
    const store = await createStore();
    store.add("one", { query: "one", sort: "score", limit: 100 });
    store.add("two", { query: "two", sort: "score", limit: 100 });

    expect(store.delete("missing")).toBe(false);
    expect(store.delete("one")).toBe(true);
    expect(store.list().map((monitor) => monitor.name)).toEqual(["two"]);
  });
});
