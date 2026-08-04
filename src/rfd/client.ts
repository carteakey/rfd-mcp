import { readFile } from "node:fs/promises";
import type {
  DealSearchParams,
  RfdOffer,
  RfdTopic,
  RfdVotes,
  SortKey,
} from "./types.js";

export const DEFAULT_TOPICS_URL = "https://rfd-fyi.pages.dev/topics.json";
export const DEFAULT_FORUM_BASE_URL = "https://forums.redflagdeals.com";

export interface RfdClientOptions {
  topicsUrl?: string;
  topicsFile?: string;
  forumBaseUrl?: string;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
}

export interface LoadTopicsOptions {
  forceRefresh?: boolean;
}

export class RfdClient {
  private readonly topicsUrl: string;
  private readonly topicsFile?: string;
  private readonly forumBaseUrl: string;
  private readonly cacheTtlMs: number;
  private readonly fetchImpl: typeof fetch;
  private cachedTopics: RfdTopic[] | null = null;
  private cacheExpiresAt = 0;
  private pendingLoad: Promise<RfdTopic[]> | null = null;

  constructor(options: RfdClientOptions = {}) {
    this.topicsUrl = options.topicsUrl ?? DEFAULT_TOPICS_URL;
    this.topicsFile = options.topicsFile;
    this.forumBaseUrl = (options.forumBaseUrl ?? DEFAULT_FORUM_BASE_URL).replace(/\/$/, "");
    this.cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 30_000);
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async loadTopics(options: LoadTopicsOptions = {}): Promise<RfdTopic[]> {
    const now = Date.now();
    if (!options.forceRefresh && this.cachedTopics && now < this.cacheExpiresAt) {
      return this.cachedTopics;
    }

    if (this.pendingLoad) return this.pendingLoad;

    const pendingLoad = this.readTopics();
    this.pendingLoad = pendingLoad;

    try {
      const topics = await pendingLoad;
      this.cachedTopics = topics;
      this.cacheExpiresAt = Date.now() + this.cacheTtlMs;
      return topics;
    } finally {
      if (this.pendingLoad === pendingLoad) this.pendingLoad = null;
    }
  }

  async searchDeals(params: DealSearchParams): Promise<RfdTopic[]> {
    const topics = await this.loadTopics();
    const filters = [params.query, ...(params.filters ?? [])]
      .filter((filter): filter is string => Boolean(filter?.trim()));
    const dealer = params.dealer?.trim().toLowerCase();

    const filtered = topics.filter((topic) => {
      if (dealer && !(topic.Offer?.dealer_name ?? "").toLowerCase().includes(dealer)) {
        return false;
      }

      const score = topic.score ?? 0;
      if (params.minScore !== undefined && score < params.minScore) return false;
      if (params.maxScore !== undefined && score > params.maxScore) return false;

      const searchText = `${topic.title} [${topic.Offer?.dealer_name ?? ""}]`;
      return filters.every((filter) => matchesFilter(searchText, filter));
    });

    return sortTopics(filtered, params.sort).slice(0, params.limit);
  }

  async getDeal(topicId: string): Promise<RfdTopic | undefined> {
    const topics = await this.loadTopics();
    return topics.find((topic) => String(topic.topic_id) === topicId.trim());
  }

  threadUrl(topic: RfdTopic): string {
    const webPath = topic.web_path || `/topic-${topic.topic_id}/`;
    return new URL(webPath, `${this.forumBaseUrl}/`).toString();
  }

  async clearCache(): Promise<void> {
    this.cachedTopics = null;
    this.cacheExpiresAt = 0;
  }

  private async readTopics(): Promise<RfdTopic[]> {
    if (this.topicsFile) {
      const text = await readFile(this.topicsFile, "utf8");
      return parseTopicsJson(text, this.topicsFile);
    }

    const response = await this.fetchImpl(this.topicsUrl, {
      headers: {
        accept: "application/json",
        "cache-control": "no-cache",
        "user-agent": "rfd-mcp/1.0",
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch RFD topics: ${response.status} ${response.statusText}`);
    }

    return normalizeTopics(await response.json());
  }
}

export function parseTopicsJson(text: string, source = "topics.json"): RfdTopic[] {
  try {
    return normalizeTopics(JSON.parse(text));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON in ${source}`);
    }
    throw error;
  }
}

export function normalizeTopics(value: unknown): RfdTopic[] {
  if (!Array.isArray(value)) {
    throw new Error("RFD topics data must be an array");
  }

  const topics: RfdTopic[] = [];
  const seenIds = new Set<number>();

  for (const entry of value) {
    const topic = normalizeTopic(entry);
    if (!topic || seenIds.has(topic.topic_id)) continue;
    seenIds.add(topic.topic_id);
    topics.push(topic);
  }

  return topics;
}

export function normalizeTopic(value: unknown): RfdTopic | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const record = value as Record<string, unknown>;
  const topicId = toNumber(record.topic_id);
  if (topicId === undefined) return null;

  const normalizedRecord = { ...record };
  delete normalizedRecord.votes;
  delete normalizedRecord.offer;

  const topic: RfdTopic = {
    ...normalizedRecord,
    topic_id: topicId,
    title: typeof record.title === "string" ? record.title : String(record.title ?? ""),
    web_path: typeof record.web_path === "string" ? record.web_path : "",
  };

  const forumId = toNumber(record.forum_id);
  if (forumId !== undefined) topic.forum_id = forumId;

  for (const key of ["total_views", "total_replies", "score"] as const) {
    const number = toNumber(record[key]);
    if (number !== undefined) topic[key] = number;
    else delete topic[key];
  }

  for (const key of ["post_time", "last_post_time"] as const) {
    if (typeof record[key] === "string") topic[key] = record[key];
    else delete topic[key];
  }

  const votes = normalizeVotes(record.Votes ?? record.votes);
  if (votes) topic.Votes = votes;
  else delete topic.Votes;

  const offer = normalizeOffer(record.Offer ?? record.offer);
  if (offer) topic.Offer = offer;
  else delete topic.Offer;

  return topic;
}

export function normalizeVotes(value: unknown): RfdVotes | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;

  const record = value as Record<string, unknown>;
  const votes: RfdVotes = { ...record };
  for (const key of ["total_up", "total_down"] as const) {
    const number = toNumber(record[key]);
    if (number !== undefined) votes[key] = number;
    else delete votes[key];
  }
  return votes;
}

export function normalizeOffer(value: unknown): RfdOffer | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;

  const record = value as Record<string, unknown>;
  const offer: RfdOffer = { ...record };
  if (record.dealer_name !== undefined) offer.dealer_name = String(record.dealer_name);
  if (record.url !== undefined) offer.url = String(record.url);
  return offer;
}

export function sortTopics(topics: RfdTopic[], sort: SortKey): RfdTopic[] {
  const sorted = [...topics];

  sorted.sort((a, b) => {
    switch (sort) {
      case "title":
        return a.title.localeCompare(b.title);
      case "post_time":
        return dateValue(b.last_post_time) - dateValue(a.last_post_time);
      case "thread_start":
        return dateValue(b.post_time) - dateValue(a.post_time);
      case "replies":
        return (b.total_replies ?? 0) - (a.total_replies ?? 0);
      case "views":
        return (b.total_views ?? 0) - (a.total_views ?? 0);
      case "score":
      default:
        return (b.score ?? 0) - (a.score ?? 0);
    }
  });

  return sorted;
}

export function matchesFilter(searchText: string, rawFilter: string): boolean {
  const filter = rawFilter.trim();
  if (!filter) return true;

  const regexLiteral = filter.match(/^\/(.+)\/([gimsuy]*)$/);
  if (regexLiteral) {
    try {
      const regex = new RegExp(regexLiteral[1], regexLiteral[2]);
      regex.lastIndex = 0;
      return regex.test(searchText);
    } catch {
      return searchText.toLowerCase().includes(filter.toLowerCase());
    }
  }

  return searchText.toLowerCase().includes(filter.toLowerCase());
}

function dateValue(value: string | undefined): number {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}
