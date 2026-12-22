import "dotenv/config";
import express from "express";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { chunks, embed, rank, answer } from "./rag.js";
import { page } from "./page.js";

export function createApp(
  dir = "data",
  ai = Boolean(process.env.OPENAI_API_KEY),
) {
  mkdirSync(dir, { recursive: true });
  const file = dir + "/items.json";
  const items = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  function save(next) {
    writeFileSync(file + ".tmp", JSON.stringify(next));
    renameSync(file + ".tmp", file);
  }
  const summary = ({ id, title, url, type, createdAt, text }) => ({
    id,
    title,
    url,
    type,
    createdAt,
    preview: text.slice(0, 180),
  });
  const app = express();
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () =>
      console.log(
        JSON.stringify({
          method: req.method,
          path: req.path,
          status: res.statusCode,
          ms: Date.now() - start,
        }),
      ),
    );
    next();
  });
  app.use(express.json({ limit: "512kb" }));
  app.get("/items", (_, res) => res.json({ ai, items: items.map(summary) }));
  app.post("/ingest", async (req, res) => {
    const { type, content } = req.body || {};
    if (
      !["note", "url"].includes(type) ||
      typeof content !== "string" ||
      !content.trim()
    )
      return res.status(400).json({ error: "Enter a note or URL." });
    const value = content.trim();
    let source = { text: value, title: value.split("\n")[0].slice(0, 75) };
    if (type === "url") {
      try {
        source = await page(value);
      } catch {
        return res
          .status(422)
          .json({
            error:
              "Use a direct public HTML or text URL without redirects (2 MB maximum).",
          });
      }
    }
    if (!source.text || source.text.length > 50000)
      return res
        .status(422)
        .json({ error: "Content must contain 1–50,000 characters." });
    const parts = chunks(source.text);
    const item = {
      ...source,
      id: randomUUID(),
      type,
      createdAt: new Date().toISOString(),
      parts,
      vectors: ai ? await embed(parts) : null,
    };
    save([item, ...items]);
    items.unshift(item);
    res.status(201).json(summary(item));
  });
  app.post("/query", async (req, res) => {
    const q = req.body?.question;
    if (typeof q !== "string" || !q.trim() || q.length > 1000)
      return res
        .status(400)
        .json({ error: "Enter a question of up to 1,000 characters." });
    if (!items.length)
      return res.status(409).json({ error: "Save a source first." });
    if (ai) {
      for (const item of items.filter((i) => !i.vectors)) {
        item.vectors = await embed(item.parts);
        save(items);
      }
    }
    const sources = rank(items, q, ai ? (await embed([q]))[0] : null);
    const result = !sources.length
      ? "No matching passages found."
      : ai
        ? await answer(q, sources)
        : "Keyword matches are shown below. Configure OpenAI for generated answers.";
    res.json({ answer: result, sources });
  });
  app.use(express.static("dist"));
  app.use((err, req, res, next) => {
    console.error(
      JSON.stringify({ error: err.name, code: err.code, status: err.status }),
    );
    if (err.status === 400 || err.status === 413)
      return res
        .status(err.status)
        .json({ error: "Invalid or oversized JSON." });
    if (err.syscall && err.syscall !== "getaddrinfo")
      return res.status(500).json({ error: "Storage failed." });
    res
      .status(502)
      .json({
        error: "AI request failed. Check your API key, quota and connection.",
      });
  });
  return app;
}
