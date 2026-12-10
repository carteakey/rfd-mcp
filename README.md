# rfd-mcp (Archived — Merged into [`carteakey/barfd`](https://github.com/carteakey/barfd))

> **This standalone repository has been merged into [`carteakey/barfd`](https://github.com/carteakey/barfd) (*Better Alternative RFD*) and archived.**
>
> MCP is now built natively into the app as a zero-dependency **Streamable HTTP `/mcp` endpoint** backed directly by the cached deals KV store — no local stdio binary or Node build required:
>
> - **Repository:** https://github.com/carteakey/barfd
> - **Hosted MCP endpoint:** `https://rfd.carteakey.dev/mcp`
> - **Public read-only tools:** `search_deals`, `get_deal`, `list_top_dealers`, `deal_stats`
> - **Optional auth-gated personal tools (`MCP_AUTH_TOKEN`):** `monitor_search`, `check_monitors`, `list_monitors`, `delete_monitor`, `track_deal`, `list_tracked_deals`, `update_tracked_deal`, `delete_tracked_deal`
>
> Quick client setup (Claude Code):
> ```sh
> claude mcp add --transport http barfd https://rfd.carteakey.dev/mcp
> ```
>
> ---
>
> *Original standalone README retained below for reference:*

`rfd-mcp` is a standalone local stdio MCP server for searching and monitoring RedFlagDeals topics.

It has no source or package dependency on the RFD frontend repository. It references RFD only through the cached JSON feed configured with `RFD_TOPICS_URL` or `RFD_TOPICS_FILE` (it does not scrape RedFlagDeals directly). By default it reads the hosted `rfd-fyi` feed:

    https://rfd-fyi.pages.dev/topics.json

## Self-hosting the topics feed

If you want to run everything on your own server without depending on the hosted Pages endpoint, upstream [`davegallant/rfd-fyi`](https://github.com/davegallant/rfd-fyi) ships a Docker Compose stack that caches topics locally and refreshes every 10 minutes:

```sh
git clone https://github.com/davegallant/rfd-fyi.git
cd rfd-fyi
docker compose up -d
```

Then point `rfd-mcp` at your local instance:

```text
RFD_TOPICS_URL=http://localhost:8788/topics.json
```

For local development or offline fixtures, you can also set `RFD_TOPICS_FILE` to a local JSON file.

## Install and build

From this repository root:

    npm ci
    npm run build

The compiled server is `dist/index.js`.

## Configure an MCP client

For Claude Code:

    claude mcp add rfd -- node /absolute/path/to/rfd-mcp/dist/index.js

Or add an entry like this to an MCP client configuration. The environment variables are optional.

    {
      "mcpServers": {
        "rfd": {
          "command": "node",
          "args": ["/absolute/path/to/rfd-mcp/dist/index.js"],
          "env": {
            "RFD_TOPICS_URL": "https://rfd-fyi.pages.dev/topics.json",
            "RFD_MCP_DATA_DIR": "/absolute/path/to/rfd-mcp-data"
          }
        }
      }
    }

## Tools

- `search_deals` searches topic titles and retailer names. It supports additional filter chips, `/regular expression/` filters, retailer filtering, score bounds, the same six sort keys as the frontend, and a result limit.
- `get_deal` returns the complete cached topic record plus the forum and direct-offer links for a `topic_id`.
- `monitor_search` saves a search and keeps the latest 500 seen topic IDs.
- `check_monitors` checks one or all saved searches and returns only unseen deals.
- `list_monitors` lists saved searches and their last-check state.
- `delete_monitor` removes a saved search.

RFD's cached topic schema does not contain Marketplace-style location, price, or category fields. Those filters are intentionally not exposed; the server uses the fields the RFD scraper actually stores.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `RFD_TOPICS_URL` | `https://rfd-fyi.pages.dev/topics.json` | Cached topics endpoint |
| `RFD_TOPICS_FILE` | unset | Read topics from a local JSON file instead of HTTP |
| `RFD_FORUM_BASE_URL` | `https://forums.redflagdeals.com` | Base URL for thread links |
| `RFD_MCP_CACHE_TTL_MS` | `30000` | In-memory topics cache lifetime |
| `RFD_MCP_DATA_DIR` | `~/.rfd-mcp` | Directory for monitor state |
| `RFD_MCP_MONITORS_FILE` | `$RFD_MCP_DATA_DIR/monitors.json` | Exact monitor state path |

## Tests

    npm test
    npm run build

The server uses MCP stdio transport, so stdout is reserved for protocol traffic. Diagnostics are returned as tool errors or written by dependencies to stderr.
