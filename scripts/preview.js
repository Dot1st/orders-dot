import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const mime = {
  "index.html": "text/html",
  "app.js": "text/javascript",
  "app.css": "text/css",
  "mark.svg": "image/svg+xml",
};
createServer(async (req, res) => {
  const file = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!Object.hasOwn(mime, file)) return res.writeHead(404).end();
  try {
    res.writeHead(200, {
      "Content-Type": mime[file] + "; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(await readFile(new URL("../dist/" + file, import.meta.url)));
  } catch {
    res.end("Run npm run build first.");
  }
}).listen(4187, "127.0.0.1", () =>
  console.log("Orders.Dot demo http://127.0.0.1:4187"),
);
