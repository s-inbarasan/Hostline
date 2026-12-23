# Agent Stub Adapter

This folder defines the production boundary between the Hostline browser dashboard and the future native Windows agent (`hostline-agent.exe`).

- `http-client.ts` enforces loopback-only hostnames (`127.0.0.1`, `localhost`, `::1`), attaches `X-Hostline-Request-Id`, `Authorization: Bearer ...`, and `X-Hostline-CSRF` headers, and subscribes to SSE events at `/api/v1/events`.
- Mock preview state for `/html-dev` lives exclusively in `src/data/previewData.ts` and `src/services/previewEngine.ts` and is never imported here.
