// Stranger Chat server: anonymous one-to-one text chat.
// Messages are relayed in memory only and never stored.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const PUBLIC = __dirname;
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml" };

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  if (urlPath === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }
  const file = path.join(PUBLIC, path.normalize(urlPath));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
let waiting = null; // one socket waiting for a partner
let online = 0;

function send(ws, obj) { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj)); }
function broadcastOnline() { for (const c of wss.clients) send(c, { type: "online", count: online }); }

function unpair(ws, notifyPartner = true) {
  const partner = ws.partner;
  ws.partner = null;
  if (partner) {
    partner.partner = null;
    if (notifyPartner) send(partner, { type: "partner_left" });
  }
  if (waiting === ws) waiting = null;
}

function findPartner(ws) {
  unpair(ws, true);
  if (waiting && waiting !== ws && waiting.readyState === waiting.OPEN && !waiting.partner) {
    const partner = waiting;
    waiting = null;
    ws.partner = partner;
    partner.partner = ws;
    send(ws, { type: "matched", partnerCountry: partner.country || "" });
    send(partner, { type: "matched", partnerCountry: ws.country || "" });
  } else {
    waiting = ws;
    send(ws, { type: "waiting" });
  }
}

wss.on("connection", (ws) => {
  online++;
  ws.partner = null;
  ws.country = "";
  ws.msgTimes = [];
  broadcastOnline();

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === "find") {
      ws.country = String(msg.country || "").slice(0, 40);
      findPartner(ws);
    } else if (msg.type === "message" && ws.partner) {
      const text = String(msg.text || "").trim().slice(0, 1000);
      if (!text) return;
      const now = Date.now();
      ws.msgTimes = ws.msgTimes.filter((t) => now - t < 10000);
      if (ws.msgTimes.length >= 20) { send(ws, { type: "slow_down" }); return; }
      ws.msgTimes.push(now);
      send(ws.partner, { type: "message", text });
    } else if (msg.type === "typing" && ws.partner) {
      send(ws.partner, { type: "typing" });
    } else if (msg.type === "stop") {
      unpair(ws, true);
      send(ws, { type: "stopped" });
    }
  });

  ws.on("close", () => {
    online = Math.max(0, online - 1);
    unpair(ws, true);
    broadcastOnline();
  });
});

setInterval(() => { for (const c of wss.clients) if (c.readyState === c.OPEN) c.ping(); }, 30000);

server.listen(PORT, () => console.log(`Stranger Chat running on http://localhost:${PORT}`));
