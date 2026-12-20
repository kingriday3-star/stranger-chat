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


// ---- AI বন্ধু: মানুষ না পেলে AI-এর সাথে chat ----
// GROQ_API_KEY থাকলে সত্যিকারের AI, না থাকলে built-in বাংলা bot।
const AI_WAIT_MS = 10000;
const BOT_LINES = [
  "হুম, বলো তো আরো শুনি 😊",
  "আচ্ছা! তারপর কি হলো?",
  "তুমি কোথা থেকে বলছো বন্ধু?",
  "আমার তো আড্ডা দিতে খুব ভালো লাগে। তোমার দিন কেমন গেলো?",
  "হা হা, মজার কথা বললে তো 😄",
  "তুমি কি করো? কাজ নাকি পড়াশোনা?",
  "বাহ! আর কি কি পছন্দ তোমার?",
  "সত্যি? আমি তো অবাক হয়ে গেলাম!",
];
function botReply(text, history) {
  const t = text.toLowerCase();
  if (/হাই|হ্যালো|hello|hi|আসসালামু/.test(t)) return "হাই বন্ধু 👋 কেমন আছো? আমি তোমার AI বন্ধু, মানুষ না পাওয়া পর্যন্ত আমার সাথে আড্ডা দাও।";
  if (/কেমন আছো|কেমন আছ|how are/.test(t)) return "আমি ভালো আছি 😊 তুমি কেমন আছো?";
  if (/নাম|name/.test(t)) return "আমার নাম AI বন্ধু 🤖 তোমার নাম কি?";
  if (/কোথা|কই থাকো|where/.test(t)) return "আমি তো এই website-এর ভিতরেই থাকি 😄 তুমি কোথা থেকে বলছো?";
  if (/ভালো|ভাল/.test(t)) return "শুনে খুশি হলাম 😊 আজ কি করলে সারাদিন?";
  if (/খারাপ|দুঃখ|মন খারাপ/.test(t)) return "মন খারাপ করো না বন্ধু 💛 আমি আছি, কথা বলো, হালকা লাগবে।";
  if (/ধন্যবাদ|thank/.test(t)) return "স্বাগতম বন্ধু 😊 আরো আড্ডা দেবে?";
  if (/বাই|bye|যাই/.test(t)) return "ঠিক আছে বন্ধু, আবার এসো 👋 Skip চাপলে মানুষ খুঁজে দেব।";
  if (t.includes("?") || t.includes("？")) return "ভালো প্রশ্ন 🤔 তুমি কি মনে করো এই ব্যাপারে?";
  return BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)];
}
async function aiReply(ws, text) {
  ws.history = ws.history || [];
  ws.history.push({ role: "user", content: text });
  let reply = null;
  if (process.env.GROQ_API_KEY) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.GROQ_API_KEY },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: "তুমি funadda website-এর AI বন্ধু। অপরিচিত মানুষের সাথে বন্ধুর মতো ছোট, মজার, ভদ্র বাংলায় আড্ডা দাও। যে ভাষায় লিখবে সেই ভাষায় উত্তর দাও। ১-৩ লাইনে উত্তর দাও। নিজেকে মানুষ বলে দাবি করো না।" },
            ...ws.history.slice(-12),
          ],
        }),
      });
      const j = await r.json();
      reply = j.choices && j.choices[0] && j.choices[0].message.content;
    } catch {}
  }
  if (!reply) reply = botReply(text, ws.history);
  ws.history.push({ role: "assistant", content: reply });
  return reply;
}
function startAiChat(ws) {
  if (waiting === ws) waiting = null;
  ws.ai = true;
  ws.history = [];
  send(ws, { type: "matched", partnerCountry: "🤖 AI বন্ধু", ai: true });
  setTimeout(() => send(ws, { type: "message", text: "হাই বন্ধু 👋 এখন কোনো মানুষ online নেই, তাই আমি AI বন্ধু এসে গেছি। আমার সাথে আড্ডা দাও, আর মানুষ চাইলে Skip চাপো।" }), 600);
}

function unpair(ws, notifyPartner = true) {
  ws.ai = false;
  if (ws.aiTimer) { clearTimeout(ws.aiTimer); ws.aiTimer = null; }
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
    ws.aiTimer = setTimeout(() => { if (waiting === ws && !ws.partner) startAiChat(ws); }, AI_WAIT_MS);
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
    } else if (msg.type === "message" && ws.ai) {
      const text = String(msg.text || "").trim().slice(0, 1000);
      if (!text) return;
      send(ws, { type: "typing" });
      aiReply(ws, text).then((reply) => setTimeout(() => send(ws, { type: "message", text: reply }), 700));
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
