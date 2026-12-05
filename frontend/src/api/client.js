const DEFAULT_TIMEOUT_MS = 60000;
const AI_TIMEOUT_MS = 180000;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status = 500, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

async function request(path, { method = 'GET', body = null, timeout = DEFAULT_TIMEOUT_MS, signal = null } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: body !== null ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== null ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await res.json() : await res.text();

    if (!res.ok) {
      const msg =
        (isJson && (data?.detail?.message || data?.detail || data?.message)) ||
        `Request failed (${res.status})`;
      throw new ApiError(typeof msg === 'string' ? msg : JSON.stringify(msg), res.status, data);
    }

    if (isJson && data && data.status === 'ok' && 'data' in data) {
      return data.data;
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError('Request timed out or was cancelled', 408);
    }
    if (err instanceof ApiError) throw err;
    throw new ApiError(err.message || 'Network error — ensure FastAPI backend is running on port 8765', 0);
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

function post(path, body = {}, opts = {}) {
  return request(path, { method: 'POST', body, ...opts });
}

export const api = {
  // Health & Status
  health: () => request('/health', { timeout: 5000 }),
  status: () => request('/api/status', { timeout: 8000 }),
  getProvider: () => post('/skills/provider'),
  switchProvider: (provider, model = null) => post('/skills/provider/switch', { provider, model }),
  nvidiaModels: (refresh = false) => request(`/skills/nvidia/models${refresh ? '?refresh=true' : ''}`),
  getSettings: () => request('/skills/settings'),
  saveSettings: (settings) => post('/skills/settings', { settings }),

  // Market Overview
  morningBrief: () => post('/skills/morning_brief'),
  quote: (symbol, exchange = 'NSE') => post('/skills/quote', { symbol, exchange }),
  ohlcv: (symbol, days = 90, interval = 'day', exchange = 'NSE') =>
    post('/skills/ohlcv', { symbol, days, interval, exchange }),
  flows: () => post('/skills/flows'),
  macro: (symbol = null) => post('/skills/macro', { symbol }),
  deals: (symbol = null, days = 5) => post('/skills/deals', { symbol, days }),
  earnings: (symbols = null) => post('/skills/earnings', { symbols }),
  patterns: (symbol = null) => post('/skills/patterns', { symbol }),
  mostActive: (by = 'volume', limit = 12) => post('/skills/most_active', { by, limit }),

  // Quant & Valuation
  fundamentals: (symbol) => post('/skills/fundamentals', { symbol }),
  sentiment: (symbol, exchange = 'NSE') => post('/skills/sentiment', { symbol, exchange }),
  dcf: (symbol, growth_rate = null, wacc = null) => post('/skills/dcf', { symbol, growth_rate, wacc }),
  mtf: (symbol) => post('/skills/mtf', { symbol }),

  // Options & Derivatives
  gex: (symbol, expiry = null) => post('/skills/gex', { symbol, expiry }),
  ivSmile: (symbol, expiry = null) => post('/skills/iv_smile', { symbol, expiry }),
  oiProfile: (symbol, exchange = 'NSE') => post('/skills/oi_profile', { symbol, exchange }),
  optionsChain: (symbol, exchange = 'NSE') => post('/skills/options_chain', { symbol, exchange }),
  scanOptions: (quick = true, symbols = null) =>
    post('/skills/scan', { scan_type: 'options', filters: { quick, ...(symbols ? { symbols } : {}) } }, { timeout: AI_TIMEOUT_MS }),

  // AI Research & Chat
  quickAnalyze: (symbol, exchange = 'NSE') =>
    post('/skills/quick_analyze', { symbol, exchange }, { timeout: AI_TIMEOUT_MS }),
  analyzeHint: (stream_id, hint) => post('/skills/analyze/hint', { stream_id, hint }),
  analyzeFollowup: (symbol, question, context = {}, session_id = 'web-ui', exchange = 'NSE') =>
    post('/skills/analyze/followup', { symbol, exchange, question, session_id, context }, { timeout: AI_TIMEOUT_MS }),
  chat: (message, session_id = 'web-ui') =>
    post('/skills/chat', { message, session_id }, { timeout: AI_TIMEOUT_MS }),
  resetChat: (session_id = 'web-ui') => post('/skills/chat/reset', { session_id }),

  // Memory, Drift & Strategy Library
  memory: () => post('/skills/memory'),
  memoryQuery: (params = {}) => post('/skills/memory/query', params),
  drift: () => post('/skills/drift'),
  strategyLibrary: (category = null, strategy_type = 'all') =>
    post('/skills/strategy_library', { category, strategy_type }),
};

/**
 * Subscribe to the SSE multi-agent analysis stream for a symbol.
 * Returns a cleanup function to close the EventSource.
 */
export function streamAnalyze(symbol, exchange = 'NSE', handlers = {}) {
  const url = `${API_BASE_URL}/skills/analyze/stream?symbol=${encodeURIComponent(symbol)}&exchange=${encodeURIComponent(exchange)}`;
  const es = new EventSource(url, { withCredentials: true });

  es.onmessage = (evt) => {
    try {
      const payload = JSON.parse(evt.data);
      switch (payload.type) {
        case 'started':
          handlers.onStarted?.(payload);
          break;
        case 'analyst':
          handlers.onAnalyst?.(payload);
          break;
        case 'phase':
          handlers.onPhase?.(payload.phase);
          break;
        case 'hint_ack':
          handlers.onHintAck?.(payload.hint);
          break;
        case 'hint_applied':
          handlers.onHintApplied?.(payload.hint_text);
          break;
        case 'synthesis_text':
          handlers.onSynthesis?.(payload.text);
          break;
        case 'done':
          handlers.onDone?.(payload);
          es.close();
          break;
        case 'error':
          handlers.onError?.(payload.message || 'Analysis failed');
          es.close();
          break;
        default:
          break;
      }
    } catch {
      // ignore malformed keepalives
    }
  };

  es.onerror = () => {
    handlers.onError?.('Stream connection lost. Ensure backend is running on port 8765.');
    es.close();
  };

  return () => es.close();
}
