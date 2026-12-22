import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

async function api(path, body) {
  const response = await fetch(
    "/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function Source({ item }) {
  return item.url ? (
    <a href={item.url} target="_blank" rel="noreferrer">
      {item.title} ↗
    </a>
  ) : (
    <strong>{item.title}</strong>
  );
}
function App() {
  const [items, setItems] = useState([]),
    [mode, setMode] = useState("Connecting…");
  const [type, setType] = useState("note"),
    [draft, setDraft] = useState({ note: "", url: "" });
  const [question, setQuestion] = useState(""),
    [result, setResult] = useState(null);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    api("items")
      .then((r) => {
        setItems(r.items);
        setMode(r.ai ? "AI search" : "Keyword mode");
      })
      .catch((e) => {
        setMode("Offline");
        setError(e.message);
      });
  }, []);
  async function submit(e, path) {
    e.preventDefault();
    setBusy(path);
    setError("");
    try {
      if (path === "ingest") {
        const item = await api(path, { type, content: draft[type] });
        setItems((old) => [item, ...old]);
        setDraft({ ...draft, [type]: "" });
      } else {
        setResult(null);
        setResult({ ...(await api(path, { question })), question });
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <main>
      <header>
        <b>
          <i>◫</i> Folio
        </b>
        <small>●　{mode}</small>
      </header>
      <h1>
        Knowledge inbox<span>.</span>
      </h1>
      <p>Save notes and links, then ask questions across your collection.</p>
      {error && <p role="alert">{error}</p>}
      <div className="grid">
        <div>
          <form onSubmit={(e) => submit(e, "ingest")}>
            <div className="tabs">
              {["note", "url"].map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={type === t}
                  disabled={!!busy}
                  onClick={() => setType(t)}
                >
                  {t === "note" ? "✎  Note" : "↗  URL"}
                </button>
              ))}
            </div>
            <textarea
              required
              aria-label={type}
              disabled={!!busy}
              maxLength={50000}
              value={draft[type]}
              onChange={(e) => setDraft({ ...draft, [type]: e.target.value })}
              placeholder={
                type === "note"
                  ? "Write or paste a note…"
                  : "https://example.com/article"
              }
            />
            <button disabled={!!busy || !draft[type].trim()}>
              {busy === "ingest" ? "Saving…" : "+  Save " + type}
            </button>
          </form>
          <h2>
            Saved sources　<small>{items.length}</small>
          </h2>
          {!items.length && <p>Your saved notes and links will appear here.</p>}
          {items.map((item) => (
            <article key={item.id}>
              <small>
                {item.type.toUpperCase()}　·　
                {new Date(item.createdAt).toLocaleString()}
              </small>
              <div>
                <Source item={item} />
              </div>
              {item.preview !== item.title && <p>{item.preview}</p>}
            </article>
          ))}
        </div>
        <section>
          <h2>
            <span>✦</span> Ask your inbox
          </h2>
          <form onSubmit={(e) => submit(e, "query")}>
            <textarea
              aria-label="Question"
              placeholder="What would you like to know?"
              maxLength={1000}
              value={question}
              disabled={!!busy}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button disabled={!!busy || !question.trim() || !items.length}>
              {busy === "query" ? "Searching…" : "Ask  →"}
            </button>
          </form>
          <div aria-live="polite">
            {result ? (
              <>
                <h3>{result.question}</h3>
                <p>{result.answer}</p>
                {result.sources.map((s, i) => (
                  <article key={i}>
                    <span>[{i + 1}] </span>
                    <Source item={s} />
                    <p>{s.text}</p>
                  </article>
                ))}
              </>
            ) : (
              <p>
                {items.length
                  ? "Answers and source passages will appear here."
                  : "Save your first source to start asking questions."}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
