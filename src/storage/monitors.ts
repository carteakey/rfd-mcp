import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DealSearchParams, SavedMonitor } from "../rfd/types.js";

const MAX_SEEN_IDS = 500;

export class MonitorStore {
  readonly filePath: string;

  constructor(filePath = defaultMonitorFilePath()) {
    this.filePath = filePath;
  }

  list(): SavedMonitor[] {
    if (!fs.existsSync(this.filePath)) return [];

    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      return Array.isArray(parsed) ? parsed as SavedMonitor[] : [];
    } catch {
      return [];
    }
  }

  get(name: string): SavedMonitor | undefined {
    return this.list().find((monitor) => monitor.name === name);
  }

  add(name: string, params: DealSearchParams): SavedMonitor {
    const normalizedName = name.trim();
    if (!normalizedName) throw new Error("Monitor name cannot be empty.");

    const monitors = this.list();
    if (monitors.some((monitor) => monitor.name === normalizedName)) {
      throw new Error(`Monitor "${normalizedName}" already exists. Choose a different name.`);
    }

    const monitor: SavedMonitor = {
      id: crypto.randomUUID(),
      name: normalizedName,
      params,
      seenIds: [],
      createdAt: new Date().toISOString(),
      lastChecked: null,
    };

    monitors.push(monitor);
    this.save(monitors);
    return monitor;
  }

  updateSeenIds(name: string, newIds: string[]): SavedMonitor | undefined {
    const monitors = this.list();
    const monitor = monitors.find((candidate) => candidate.name === name);
    if (!monitor) return undefined;

    const combined = [...new Set([...(monitor.seenIds ?? []), ...newIds])];
    monitor.seenIds = combined.slice(-MAX_SEEN_IDS);
    monitor.lastChecked = new Date().toISOString();
    this.save(monitors);
    return monitor;
  }

  delete(name: string): boolean {
    const monitors = this.list();
    const index = monitors.findIndex((monitor) => monitor.name === name);
    if (index === -1) return false;

    monitors.splice(index, 1);
    this.save(monitors);
    return true;
  }

  private save(monitors: SavedMonitor[]): void {
    const directory = path.dirname(this.filePath);
    fs.mkdirSync(directory, { recursive: true });

    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, `${JSON.stringify(monitors, null, 2)}\n`, "utf8");
    fs.renameSync(temporaryPath, this.filePath);
  }
}

export function defaultMonitorFilePath(): string {
  if (process.env.RFD_MCP_MONITORS_FILE) {
    return path.resolve(process.env.RFD_MCP_MONITORS_FILE);
  }

  const dataDirectory = process.env.RFD_MCP_DATA_DIR
    ? path.resolve(process.env.RFD_MCP_DATA_DIR)
    : path.join(os.homedir(), ".rfd-mcp");
  return path.join(dataDirectory, "monitors.json");
}
