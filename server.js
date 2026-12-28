const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

function readData() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'data.json'), 'utf8'));
  } catch (e) {
    return { settings: { title: '30 Days Challenge', targetAmount: 90000, totalDays: 30, startDate: null }, participants: [], luckyWinners: [] };
  }
}

// Deterministic bot draw: same result every load once the challenge has ended.
function botDraw(names, seedText) {
  let seed = 0;
  for (const ch of seedText) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pool = names.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 5);
}

function board() {
  const data = readData();
  const settings = data.settings || {};
  const participants = (data.participants || [])
    .map(p => ({ name: String(p.name || ''), amount: Number(p.amount) || 0 }))
    .filter(p => p.name)
    .sort((a, b) => b.amount - a.amount);
  const totalCollected = participants.reduce((s, p) => s + p.amount, 0);
  const totalDays = settings.totalDays || 30;
  let day = null, ended = false;
  if (settings.startDate) {
    const start = new Date(settings.startDate + 'T00:00:00+05:30');
    const diff = Math.floor((Date.now() - start.getTime()) / 86400000);
    day = Math.min(Math.max(diff + 1, 0), totalDays);
    ended = diff >= totalDays;
  }
  let luckyWinners = data.luckyWinners || [];
  if (!luckyWinners.length && ended && participants.length) {
    luckyWinners = botDraw(participants.map(p => p.name), participants.map(p => p.name).join('|') + settings.startDate);
  }
  return { settings, participants, totalCollected, day, ended, luckyWinners };
}

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }
  if (url === '/api/board') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(board()));
  }
  if (url === '/' || url === '/index.html') {
    fs.readFile(path.join(ROOT, 'public', 'index.html'), (err, buf) => {
      if (err) { res.writeHead(500); return res.end('Server error'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

server.listen(PORT, () => console.log('30 Days Challenge listening on ' + PORT));
