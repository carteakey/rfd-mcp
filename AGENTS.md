# AGENTS.md

`rfd-mcp` is a standalone repository. Do not import source files, package metadata, or runtime code from the separate `rfd` repository.

The only RFD integration boundary is the configured topics JSON source:

- `RFD_TOPICS_URL` for an HTTP topics endpoint.
- `RFD_TOPICS_FILE` for a local JSON fixture or exported feed.

Keep the MCP server's tool contract and monitor storage self-contained here. Update `README.md` when configuration or behavior changes.

Run verification with:

- `npm test`
- `npm run build`

The server uses stdio transport; keep protocol output on stdout and diagnostics on stderr.
