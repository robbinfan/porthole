import { createServer, IncomingMessage, ServerResponse } from 'http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { homedir }       from 'os';
import { WebSocketServer, WebSocket } from 'ws';
import { McpServer }                  from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport }       from '@modelcontextprotocol/sdk/server/stdio.js';
import { z }                          from 'zod';
import { getGuidelines, AVAILABLE_MODULES } from './guidelines.js';

// ── Config ────────────────────────────────────────────────────
const PORT       = parseInt(process.env.CANVAS_PORT || '8080', 10);
const __dirname  = dirname(fileURLToPath(import.meta.url));
const CANVAS_HTML = readFileSync(join(__dirname, '..', 'public', 'canvas.html'), 'utf8');
const LOGO_SVG    = readFileSync(join(__dirname, '..', 'assets', 'porthole-logo.svg'), 'utf8');
const PKG_VERSION = (() => {
  try { return JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')).version || '0.0.0'; }
  catch { return '0.0.0'; }
})();

// ── Widget state ──────────────────────────────────────────────
interface WidgetEntry {
  id:          string;
  title:       string;
  widget_code: string;
  timestamp:   number;
  width:       number;
  height:      number;
  tag?:        string;
}

const history: WidgetEntry[] = [];

function pushWidget(entry: WidgetEntry): void {
  const idx = history.findIndex(e => e.id === entry.id);
  if (idx >= 0) history.splice(idx, 1);
  history.unshift(entry);
  if (history.length > 50) history.pop();
  saveHistory();
}

// ── Persistence ───────────────────────────────────────────────
const DATA_DIR      = join(homedir(), '.porthole');
const HISTORY_FILE  = join(DATA_DIR, 'history.json');

const MAX_AGE_SEC = 2 * 60 * 60; // GC: remove widgets older than 2 hours
const GC_INTERVAL = 5 * 60 * 1000; // Run GC every 5 minutes

function saveHistory(): void {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(HISTORY_FILE, JSON.stringify(history), 'utf8');
  } catch (err) {
    process.stderr.write(`[canvas-server] save error: ${err}\n`);
  }
}

function loadHistory(): void {
  try {
    if (!existsSync(HISTORY_FILE)) return;
    const data = JSON.parse(readFileSync(HISTORY_FILE, 'utf8'));
    if (Array.isArray(data)) {
      history.length = 0;
      data.forEach((e: WidgetEntry) => history.push(e));
    }
  } catch (err) {
    process.stderr.write(`[canvas-server] load error: ${err}\n`);
  }
}

function clearHistory(): void {
  history.length = 0;
  try {
    if (existsSync(HISTORY_FILE)) {
      writeFileSync(HISTORY_FILE, '[]', 'utf8');
    }
  } catch {}
}

function gcHistory(): void {
  const now = Math.floor(Date.now() / 1000);
  const before = history.length;
  for (let i = history.length - 1; i >= 0; i--) {
    if (now - history[i].timestamp > MAX_AGE_SEC) {
      const removed = history.splice(i, 1)[0];
      broadcast({ type: 'removed', id: removed.id });
    }
  }
  if (history.length < before) {
    saveHistory();
    process.stderr.write(`[canvas-server] gc: removed ${before - history.length} expired widgets\n`);
  }
}

// ── WebSocket clients ─────────────────────────────────────────
const clients = new Set<WebSocket>();

function broadcast(msg: object): void {
  const data = JSON.stringify(msg);
  for (const c of clients) {
    if (c.readyState === WebSocket.OPEN) c.send(data);
  }
}

// ── HTTP server ───────────────────────────────────────────────
const httpServer = createServer((req: IncomingMessage, res: ServerResponse) => {
  const url = req.url ?? '/';

  // Logo
  if (url === '/logo.svg') {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });
    res.end(LOGO_SVG);
    return;
  }

  // Health check
  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, widgets: history.length, clients: clients.size }));
    return;
  }

  // Hook endpoint — receives Stop/Notification from remote hooks
  if (url === '/hook' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        broadcast({
          type:    'hook',
          event:   payload.hook_event_name ?? payload.event ?? '',
          message: payload.message ?? payload.msg ?? '',
        });
      } catch {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // Test endpoint — POST /api/widget to push a widget without MCP
  if (url === '/api/widget' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        const entry: WidgetEntry = {
          id:          crypto.randomUUID(),
          title:       payload.title ?? 'test widget',
          widget_code: payload.widget_code ?? '',
          timestamp:   Math.floor(Date.now() / 1000),
          width:       payload.width  ?? 900,
          height:      payload.height ?? 620,
        };
        pushWidget(entry);
        broadcast({ type: 'widget', ...entry, loading_messages: payload.loading_messages ?? [] });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, id: entry.id }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end('{"error":"invalid json"}');
      }
    });
    return;
  }

  // Canvas app
  res.writeHead(200, {
    'Content-Type':  'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  res.end(CANVAS_HTML);
});

// ── WebSocket server ──────────────────────────────────────────
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

wss.on('connection', (ws: WebSocket) => {
  clients.add(ws);

  // Send full history on connect so the browser can restore sidebar
  ws.send(JSON.stringify({ type: 'history', items: history, version: PKG_VERSION }));

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'prompt') {
        process.stderr.write(`[canvas] sendPrompt id=${msg.id}: ${msg.message}\n`);
        resolvePending(msg.id, msg.message);
      } else if (msg.type === 'remove' && msg.id) {
        const idx = history.findIndex(e => e.id === msg.id);
        if (idx >= 0) {
          history.splice(idx, 1);
          saveHistory();
          // Broadcast removal to all other clients
          for (const c of clients) {
            if (c !== ws && c.readyState === WebSocket.OPEN) {
              c.send(JSON.stringify({ type: 'removed', id: msg.id }));
            }
          }
        }
      }
    } catch {}
  });

  ws.on('close', () => clients.delete(ws));
  ws.on('error', () => clients.delete(ws));
});

// sendPrompt results — logged only, no blocking
function resolvePending(id: string, message: string): void {
  process.stderr.write(`[canvas] sendPrompt id=${id}: ${message}\n`);
}

// ── MCP Server ────────────────────────────────────────────────
export function createMcpServer(): McpServer {
  const server = new McpServer({
    name:    'porthole',
    version: '1.0.0',
  });

  // visualize_read_me
  server.tool(
    'visualize_read_me',
    'Load design guidelines before calling show_widget. Silent — do NOT mention to user. ' +
    'Modules: chart | diagram | mockup | interactive | art',
    { modules: z.array(z.enum(AVAILABLE_MODULES)) },
    async ({ modules }) => ({
      content: [{ type: 'text' as const, text: getGuidelines(modules) }],
    }),
  );

  // show_widget
  server.tool(
    'show_widget',
    'Render a visual widget in the Claude Canvas browser tab at localhost:' + PORT + '. ' +
    'MUST call visualize_read_me first (set i_have_seen_read_me: true). ' +
    'widget_code is a raw HTML fragment — style → content → script order.',
    {
      i_have_seen_read_me: z.boolean(),
      title:               z.string(),
      loading_messages:    z.array(z.string()).optional(),
      widget_code:         z.string(),
      width:               z.number().optional(),
      height:              z.number().optional(),
    },
    async ({ i_have_seen_read_me, title, loading_messages, widget_code, width, height }) => {
      if (!i_have_seen_read_me) {
        return {
          content: [{
            type:    'text' as const,
            text:    'Error: call visualize_read_me first and set i_have_seen_read_me: true.',
          }],
          isError: true,
        };
      }

      const entry: WidgetEntry = {
        id:          crypto.randomUUID(),
        title:       title.replace(/_/g, ' '),
        widget_code,
        timestamp:   Math.floor(Date.now() / 1000),
        width:       width  ?? 900,
        height:      height ?? 620,
      };

      pushWidget(entry);

      // Fire-and-forget — push to canvas, return immediately
      broadcast({
        type:             'widget',
        ...entry,
        loading_messages: loading_messages ?? [],
      });

      const msg = clients.size === 0
        ? `Widget '${entry.title}' queued. Open http://localhost:${PORT} to view.`
        : `Widget '${entry.title}' sent to canvas.`;

      return { content: [{ type: 'text' as const, text: msg }] };
    },
  );

  return server;
}

// ── Start everything ──────────────────────────────────────────
export async function start(): Promise<void> {
  // Load persisted widget history
  loadHistory();
  process.stderr.write(`[canvas-server] loaded ${history.length} widgets from disk\n`);

  // GC timer — clean up expired widgets periodically
  const gcTimer = setInterval(gcHistory, GC_INTERVAL);
  gcTimer.unref(); // don't prevent process exit

  // Clean up on shutdown
  const cleanup = () => {
    clearHistory();
    process.stderr.write(`[canvas-server] shutdown — history cleared\n`);
  };
  process.on('exit', cleanup);

  // HTTP + WebSocket
  await new Promise<void>((resolve) => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      process.stderr.write(`[canvas-server] http://localhost:${PORT}\n`);
      resolve();
    });
  });

  // MCP over stdio
  const mcpServer = createMcpServer();
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);
}
