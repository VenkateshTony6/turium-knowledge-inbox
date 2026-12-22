# Folio — AI Knowledge Inbox

A single-user React and Express app for saving notes and public web pages, asking questions and reading the numbered passages behind an answer.

## Run locally

Use Node 20.19+ and npm. Run these commands from the project root.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000. Run `npm test` for API and chunking tests. Rebuild after frontend edits.

For semantic search and generated answers, copy `.env.example` to `.env`, set OPENAI_API_KEY and restart. OpenAI receives saved text for embedding and the question and retrieved passages for generation. API usage may incur charges. Without a key the app shows keyword matches only. The first AI query embeds previously saved material.

Try saving “The design review moved to Thursday at noon.” Ask “When is the design review?” and check passage [1].

## JSON API

| Method | Path | Input | Output |
| --- | --- | --- | --- |
| POST | /ingest | `{"type":"note","content":"Flight Tuesday"}` or `{"type":"url","content":"https://example.com/"}` | 201 source summary |
| GET | /items | — | 200 {ai, items} newest first |
| POST | /query | `{"question":"When is the flight?"}` | 200 {answer, sources} in citation order |

Errors return an error string in JSON. Invalid input returns 400, an empty collection 409, oversized JSON 413, unusable content 422 and AI failures 502. Request logs include path, method, status and duration.

## Design and limits

- Keep full notes or extracted page text, timestamps, source metadata, passages and embeddings in data/items.json. Atomic replacement keeps setup simple for one local process. Each write rewrites the collection and blocks the event loop. Keep data private and backed up.
- Split near whitespace at 1,200 characters with 160 characters of overlap to preserve context across boundaries. This approximates paragraph-sized excerpts without a tokenizer. Rank normalized text-embedding-3-small vectors by dot product and pass up to four positive matches to gpt-4o-mini. Citation numbers refer to the displayed passages. Verify generated claims against the excerpts.
- Accept up to 50,000 characters per item. Fetch only direct HTTP(S) public pages on default ports, pin the resolved address and skip redirects. HTML extraction cannot render JavaScript. Only the extracted text is retained for URLs.
- Linear scans and synchronous ingestion suit a small inbox. For larger deployments use PostgreSQL with pgvector, transactional updates, background indexing with retries, token-aware splitting and retrieval quality evaluations. Before network exposure add authentication, per-user isolation, rate limits and outbound network controls. Treat retrieved text as untrusted.
- Tests use temporary storage and mock OpenAI responses. They require no API key.
