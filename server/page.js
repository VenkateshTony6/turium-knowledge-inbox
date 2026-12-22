import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
import { load } from "cheerio";

export async function page(value) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.port ||
    url.username ||
    url.password
  )
    throw Error("Unsupported URL");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const { address, family } = await lookup(host);
  if (ip.process(address).range() !== "unicast")
    throw Error("Restricted address");
  const client = url.protocol === "https:" ? https : http;
  const res = await new Promise((resolve, reject) =>
    client
      .get(
        url,
        {
          family,
          lookup: (_, opts, done) => done(null, address, family),
          signal: AbortSignal.timeout(10000),
        },
        resolve,
      )
      .on("error", reject),
  );
  const type = res.headers["content-type"] || "";
  if (res.statusCode !== 200 || !/^text\/(html|plain)\b/i.test(type)) {
    res.destroy();
    throw Error("Unsupported response");
  }
  const buffers = [];
  let size = 0;
  for await (const buffer of res) {
    size += buffer.length;
    if (size > 2000000) throw Error("Page too large");
    buffers.push(buffer);
  }
  const raw = Buffer.concat(buffers).toString();
  if (type.startsWith("text/plain"))
    return { text: raw.trim(), title: host, url: url.href };
  const $ = load(raw);
  $("script,style,nav,footer,noscript,svg").remove();
  $("p,div,br,li,h1,h2,h3").after(" ");
  const content = $("article,main").first();
  return {
    text: (content.length ? content : $("body"))
      .text()
      .replace(/\s+/g, " ")
      .trim(),
    title: $("title").text().trim().slice(0, 120) || host,
    url: url.href,
  };
}
