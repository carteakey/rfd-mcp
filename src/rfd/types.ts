export const SORT_KEYS = [
  "title",
  "post_time",
  "thread_start",
  "score",
  "replies",
  "views",
] as const;

export type SortKey = (typeof SORT_KEYS)[number];

export interface RfdVotes {
  total_up?: number;
  total_down?: number;
  [key: string]: unknown;
}

export interface RfdOffer {
  dealer_name?: string;
  url?: string;
  [key: string]: unknown;
}

export interface RfdTopic {
  topic_id: number;
  forum_id?: number;
  title: string;
  total_views?: number;
  total_replies?: number;
  web_path: string;
  post_time?: string;
  last_post_time?: string;
  Votes?: RfdVotes;
  Offer?: RfdOffer;
  score?: number;
  [key: string]: unknown;
}

export interface DealSearchParams {
  query?: string;
  filters?: string[];
  dealer?: string;
  minScore?: number;
  maxScore?: number;
  sort: SortKey;
  limit: number;
}

export interface SavedMonitor {
  id: string;
  name: string;
  params: DealSearchParams;
  seenIds: string[];
  createdAt: string;
  lastChecked: string | null;
}
