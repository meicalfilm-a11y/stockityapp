import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Clipboard,
  Clock3,
  Copy,
  Lock,
  LogOut,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import './styles.css';

const AFFILIATE_LINK =
  'https://stockity.onelink.me/NiNM/7kq5rxzr?a=13ec6deec825&t=0&ac=afftop_campaign&sa=afftop_subaccount&lp=0';

const DB_KEY = 'sat_stockity_tool_db_v1';
const SESSION_KEY = 'sat_stockity_current_uid_v1';
const TWELVE_DATA_API_KEY = import.meta.env.VITE_TWELVE_DATA_API_KEY || 'demo';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const MARKET_ASSETS = [
  { asset: 'BTC/USD', symbol: 'BTCUSDT', source: 'binance', market: 'Crypto', expiry: '1 Minute' },
  { asset: 'ETH/USD', symbol: 'ETHUSDT', source: 'binance', market: 'Crypto', expiry: '1 Minute' },
  { asset: 'SOL/USD', symbol: 'SOLUSDT', source: 'binance', market: 'Crypto', expiry: '1 Minute' },
  { asset: 'BNB/USD', symbol: 'BNBUSDT', source: 'binance', market: 'Crypto', expiry: '1 Minute' },
  { asset: 'EUR/USD', symbol: 'EUR/USD', source: 'twelvedata', market: 'Forex Major', expiry: '1 Minute' },
  { asset: 'GBP/USD', symbol: 'GBP/USD', source: 'twelvedata', market: 'Forex Major', expiry: '1 Minute' },
  { asset: 'USD/JPY', symbol: 'USD/JPY', source: 'twelvedata', market: 'Forex Major', expiry: '1 Minute' },
  { asset: 'USD/CHF', symbol: 'USD/CHF', source: 'twelvedata', market: 'Forex Major', expiry: '1 Minute' },
  { asset: 'AUD/USD', symbol: 'AUD/USD', source: 'twelvedata', market: 'Forex Major', expiry: '1 Minute' },
  { asset: 'USD/CAD', symbol: 'USD/CAD', source: 'twelvedata', market: 'Forex Major', expiry: '1 Minute' },
];

async function loadDb() {
  if (!supabase) return readLocalDb();

  const { data, error } = await supabase
    .from('stockity_trader_verifications')
    .select('id,email,trader_id,status,created_at,updated_at')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return { submissions: data.map(fromSupabaseSubmission) };
}

function readLocalDb() {
  const stored = localStorage.getItem(DB_KEY);
  if (!stored) return { submissions: [] };
  try {
    return JSON.parse(stored);
  } catch {
    return { submissions: [] };
  }
}

function writeDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  window.dispatchEvent(new Event('sat-db-updated'));
}

async function upsertSubmission(payload) {
  if (supabase) {
    const { data: existing, error: findError } = await supabase
      .from('stockity_trader_verifications')
      .select('id,status,created_at')
      .eq('trader_id', payload.traderId)
      .maybeSingle();

    if (findError) throw findError;

    const row = {
      email: payload.email,
      trader_id: payload.traderId,
      status: existing?.status ?? 'Pending',
    };

    const query = existing
      ? supabase.from('stockity_trader_verifications').update(row).eq('id', existing.id).select().single()
      : supabase.from('stockity_trader_verifications').insert(row).select().single();

    const { data, error } = await query;
    if (error) throw error;
    localStorage.setItem(SESSION_KEY, payload.traderId);
    window.dispatchEvent(new Event('sat-db-updated'));
    return fromSupabaseSubmission(data);
  }

  const db = readLocalDb();
  const now = new Date().toISOString();
  const existingIndex = db.submissions.findIndex((item) => item.traderId === payload.traderId);
  const submission = {
    id: existingIndex >= 0 ? db.submissions[existingIndex].id : crypto.randomUUID(),
    email: payload.email,
    traderId: payload.traderId,
    status: existingIndex >= 0 ? db.submissions[existingIndex].status : 'Pending',
    createdAt: existingIndex >= 0 ? db.submissions[existingIndex].createdAt : now,
    updatedAt: now,
  };

  if (existingIndex >= 0) {
    db.submissions[existingIndex] = submission;
  } else {
    db.submissions.unshift(submission);
  }

  writeDb(db);
  localStorage.setItem(SESSION_KEY, payload.traderId);
  return submission;
}

async function setSubmissionStatus(id, status) {
  if (supabase) {
    const { error } = await supabase
      .from('stockity_trader_verifications')
      .update({ status })
      .eq('id', id);
    if (error) throw error;
    window.dispatchEvent(new Event('sat-db-updated'));
    return;
  }

  const db = readLocalDb();
  db.submissions = db.submissions.map((item) =>
    item.id === id ? { ...item, status, updatedAt: new Date().toISOString() } : item,
  );
  writeDb(db);
}

function fromSupabaseSubmission(row) {
  return {
    id: row.id,
    email: row.email,
    traderId: row.trader_id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function useDatabase() {
  const [db, setDb] = useState({ submissions: [] });

  useEffect(() => {
    let active = true;
    const sync = async () => {
      try {
        const nextDb = await loadDb();
        if (active) setDb(nextDb);
      } catch {
        if (active) setDb(readLocalDb());
      }
    };

    sync();
    const refreshTimer = setInterval(sync, supabase ? 5000 : 30000);
    window.addEventListener('storage', sync);
    window.addEventListener('sat-db-updated', sync);
    return () => {
      active = false;
      clearInterval(refreshTimer);
      window.removeEventListener('storage', sync);
      window.removeEventListener('sat-db-updated', sync);
    };
  }, []);

  return db;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function useMarketSignals() {
  const [state, setState] = useState({
    signals: [],
    stats: { win: 0, loss: 0, total: 0, winRate: 0 },
    loading: true,
    error: '',
    updatedAt: null,
  });

  useEffect(() => {
    let active = true;

    async function loadMarketData() {
      try {
        const settledSignals = await Promise.allSettled(MARKET_ASSETS.map(fetchSignalForAsset));
        if (!active) return;
        const signals = settledSignals
          .filter((result) => result.status === 'fulfilled')
          .map((result) => result.value);
        const failed = settledSignals.filter((result) => result.status === 'rejected').length;
        const results = signals.flatMap((signal) => signal.history);
        const win = results.filter((item) => item.result === 'WIN').length;
        const loss = results.filter((item) => item.result === 'LOSS').length;
        const total = win + loss;
        setState({
          signals,
          stats: {
            win,
            loss,
            total,
            winRate: total ? Math.round((win / total) * 100) : 0,
          },
          loading: false,
          error: failed
            ? `${failed} pairs could not be loaded. To unlock all forex majors, set VITE_TWELVE_DATA_API_KEY with your Twelve Data API key.`
            : '',
          updatedAt: new Date(),
        });
      } catch (error) {
        if (!active) return;
        setState((current) => ({
          ...current,
          loading: false,
          error: 'Real-time market data could not be loaded. Check your connection or market API limit.',
        }));
      }
    }

    loadMarketData();
    const timer = setInterval(loadMarketData, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return state;
}

async function fetchSignalForAsset(asset) {
  if (asset.source === 'twelvedata') {
    return fetchTwelveDataSignal(asset);
  }
  return fetchBinanceSignal(asset);
}

async function fetchBinanceSignal(asset) {
  const endpoint = `https://api.binance.com/api/v3/klines?symbol=${asset.symbol}&interval=1m&limit=90`;
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error(`Gagal memuat ${asset.symbol}`);
  const raw = await response.json();
  const candles = raw.map((item) => ({
    openTime: item[0],
    open: Number(item[1]),
    high: Number(item[2]),
    low: Number(item[3]),
    close: Number(item[4]),
    volume: Number(item[5]),
    closeTime: item[6],
  }));
  return buildSignalFromCandles(asset, candles);
}

async function fetchTwelveDataSignal(asset) {
  const endpoint = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(asset.symbol)}&interval=1min&outputsize=90&apikey=${TWELVE_DATA_API_KEY}`;
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error(`Gagal memuat ${asset.symbol}`);
  const payload = await response.json();
  if (!Array.isArray(payload.values)) {
    throw new Error(payload.message || `${asset.symbol} data is not available`);
  }
  const candles = payload.values
    .map((item) => {
      const time = new Date(`${item.datetime.replace(' ', 'T')}Z`).getTime();
      return {
        openTime: time,
        open: Number(item.open),
        high: Number(item.high),
        low: Number(item.low),
        close: Number(item.close),
        volume: 0,
        closeTime: time + 60_000,
      };
    })
    .reverse();
  return buildSignalFromCandles(asset, candles);
}

function buildSignalFromCandles(asset, candles) {
  const closedCandles = candles.slice(0, -1);
  const liveCandle = candles.at(-1);
  const history = backtestSignals(closedCandles);
  const current = createSignal(closedCandles);
  const lastClosed = closedCandles.at(-1);
  const callPercent = current.action === 'CALL' ? current.confidence : 100 - current.confidence;

  return {
    ...asset,
    ...current,
    entryPrice: lastClosed?.close ?? liveCandle?.close ?? 0,
    livePrice: liveCandle?.close ?? lastClosed?.close ?? 0,
    candles: candles.slice(-38),
    history,
    callPercent,
    generatedAt: lastClosed?.closeTime ?? Date.now(),
  };
}

function backtestSignals(candles) {
  const rows = [];
  for (let index = 24; index < candles.length - 1; index += 1) {
    const signal = createSignal(candles.slice(0, index + 1));
    const entry = candles[index].close;
    const exit = candles[index + 1].close;
    const win = signal.action === 'CALL' ? exit > entry : exit < entry;
    rows.push({
      time: candles[index].closeTime,
      action: signal.action,
      entry,
      exit,
      result: win ? 'WIN' : 'LOSS',
    });
  }
  return rows.slice(-30);
}

function createSignal(candles) {
  if (candles.length < 22) {
    return { action: 'CALL', confidence: 50, sentiment: 'Not enough data yet' };
  }

  const closes = candles.map((item) => item.close);
  const last = closes.at(-1);
  const previous = closes.at(-2);
  const emaFast = ema(closes.slice(-12));
  const emaSlow = ema(closes.slice(-26));
  const rsiValue = rsi(closes.slice(-15));
  const momentum = last - previous;
  const trendScore = emaFast >= emaSlow ? 1 : -1;
  const rsiScore = rsiValue >= 53 ? 1 : rsiValue <= 47 ? -1 : 0;
  const momentumScore = momentum >= 0 ? 1 : -1;
  const totalScore = trendScore + rsiScore + momentumScore;
  const action = totalScore >= 0 ? 'CALL' : 'PUT';
  const confidence = Math.min(94, Math.max(56, 56 + Math.abs(totalScore) * 10 + Math.round(Math.abs(rsiValue - 50) / 2)));

  return {
    action,
    confidence,
    sentiment: `EMA ${emaFast >= emaSlow ? 'rising' : 'falling'} | RSI ${Math.round(rsiValue)}`,
  };
}

function ema(values) {
  const multiplier = 2 / (values.length + 1);
  return values.reduce((average, value, index) => {
    if (index === 0) return value;
    return value * multiplier + average * (1 - multiplier);
  }, values[0]);
}

function rsi(values) {
  let gains = 0;
  let losses = 0;
  for (let index = 1; index < values.length; index += 1) {
    const delta = values[index] - values[index - 1];
    if (delta >= 0) gains += delta;
    else losses += Math.abs(delta);
  }
  if (losses === 0) return 100;
  const relativeStrength = gains / losses;
  return 100 - 100 / (1 + relativeStrength);
}

function formatClock(date) {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

function App() {
  const db = useDatabase();
  const [route, setRoute] = useState(() => window.location.pathname.toLowerCase());
  const [sessionTraderId, setSessionTraderId] = useState(() => localStorage.getItem(SESSION_KEY));
  const currentUser = db.submissions.find((item) => item.traderId === sessionTraderId);
  const verified = currentUser?.status === 'Active';

  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname.toLowerCase());
    const onSessionUpdated = () => setSessionTraderId(localStorage.getItem(SESSION_KEY));
    window.addEventListener('popstate', onPopState);
    window.addEventListener('sat-session-updated', onSessionUpdated);
    window.addEventListener('storage', onSessionUpdated);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('sat-session-updated', onSessionUpdated);
      window.removeEventListener('storage', onSessionUpdated);
    };
  }, []);

  function navigate(path) {
    window.history.pushState({}, '', path);
    setRoute(path.toLowerCase());
  }

  if (route === '/admin') {
    return <AdminPanel db={db} navigate={navigate} />;
  }

  return verified ? (
    <Dashboard user={currentUser} navigate={navigate} onSessionChange={setSessionTraderId} />
  ) : (
    <LockScreen user={currentUser} navigate={navigate} />
  );
}

function LockScreen({ user, navigate }) {
  const [email, setEmail] = useState(user?.email ?? '');
  const [traderId, setTraderId] = useState(user?.traderId ?? '');
  const [submitted, setSubmitted] = useState(Boolean(user));
  const [submitError, setSubmitError] = useState('');

  async function submitVerification(event) {
    event.preventDefault();
    if (!email.trim() || !traderId.trim()) return;
    try {
      setSubmitError('');
      await upsertSubmission({ email: email.trim(), traderId: traderId.trim() });
      setSubmitted(true);
    } catch {
      setSubmitError('Verification could not be submitted. Please try again in a moment.');
    }
  }

  return (
    <main className="app-shell lock-shell">
      <section className="lock-hero">
        <div className="brand-row">
          <div className="brand-mark"><Zap size={22} /></div>
          <span>Sean Alatas Trading Tools for Stockity</span>
        </div>
        <div className="trust-badge"><ShieldCheck size={16} /> Free premium access for verified accounts</div>
        <h1>Register through the official link to unlock trading signals and tools.</h1>
        <p>
          The dashboard is only active for new Stockity Trader IDs registered through Sean Alatas' affiliate link.
        </p>
      </section>

      <section className="activation-panel">
        <div className="panel-header">
          <Lock size={20} />
          <div>
            <h2>Account Activation</h2>
            <p>Start by registering, then submit your UID for admin verification.</p>
          </div>
        </div>

        <a className="primary-action" href={AFFILIATE_LINK}>
          REGISTER A FREE STOCKITY ACCOUNT
        </a>

        <div className="mini-steps">
          <span>1. Create an account</span>
          <span>2. Copy your Trader ID</span>
          <span>3. Submit verification</span>
        </div>

        <form className="activation-form" onSubmit={submitVerification}>
          <label>
            Active email
            <input
              type="email"
              value={email}
              placeholder="nama@email.com"
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            Enter your Stockity Trader ID / UID for activation
            <input
              value={traderId}
              placeholder="Contoh: 987654321"
              onChange={(event) => setTraderId(event.target.value)}
              required
            />
          </label>
          <button className="secondary-action" type="submit">Submit for Verification</button>
        </form>

        {submitError && <div className="market-error">{submitError}</div>}

        {submitted && (
          <div className="status-card pending">
            <Clock3 size={18} />
            <div>
              <strong>Status: Waiting for Admin Verification</strong>
              <span>Process takes 5-10 minutes. The dashboard will unlock automatically once your status is active.</span>
            </div>
          </div>
        )}

        <button className="text-action" onClick={() => navigate('/admin')}>
          Sean Alatas Admin Panel
        </button>
      </section>
    </main>
  );
}

function Dashboard({ user, navigate, onSessionChange }) {
  const now = useClock();
  const market = useMarketSignals();
  const [investment, setInvestment] = useState(14000);
  const [multiplier, setMultiplier] = useState(2.5);
  const [target, setTarget] = useState(250000);
  const [profit, setProfit] = useState(0);
  const [targetReached, setTargetReached] = useState(false);
  const countdown = 60 - now.getSeconds();
  const highImpact = now.getMinutes() % 10 >= 7;

  useEffect(() => {
    if (Number(target) > 0 && Number(profit) >= Number(target)) {
      setTargetReached(true);
    }
  }, [profit, target]);

  const tiers = useMemo(() => {
    const base = Number(investment) || 0;
    const multi = Number(multiplier) || 1;
    return [0, 1, 2, 3].map((tier) => ({
      label: tier === 0 ? 'Initial Entry' : `K${tier}`,
      amount: Math.round(base * multi ** tier),
    }));
  }, [investment, multiplier]);

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    onSessionChange(null);
    window.dispatchEvent(new Event('sat-session-updated'));
    navigate('/');
  }

  return (
    <main className="app-shell dashboard-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Active Account</span>
          <h1>Trading Tools</h1>
          <p>{user.email} | UID {user.traderId}</p>
        </div>
        <button className="icon-button" aria-label="Log out" onClick={logout}><LogOut size={19} /></button>
      </header>

      <section className={`news-banner ${highImpact ? 'danger' : 'calm'}`}>
        <Activity size={18} />
        <span>
          {highImpact
            ? 'High Impact News Detected. Signals are temporarily paused to protect your capital.'
            : 'News conditions are clear. Keep using disciplined money management.'}
        </span>
      </section>

      <section className="signal-section">
        <div className="section-title">
          <div>
            <span className="eyebrow">Real-Time</span>
            <h2>Trading Signals</h2>
          </div>
          <div className="timer-pill"><Clock3 size={16} /> {countdown}s</div>
        </div>
        {market.error && <div className="market-error">{market.error}</div>}
        <div className="signal-list">
          {market.signals.map((signal, index) => (
            <SignalCard
              key={signal.asset}
              signal={signal}
              clock={formatClock(now)}
              muted={highImpact && index > 0}
            />
          ))}
        </div>
      </section>

      <section className="tool-grid">
        <div className="tool-panel">
          <div className="section-title compact">
            <h2>Martingale Calculator</h2>
            <BarChart3 size={19} />
          </div>
          <div className="input-row">
            <label>
              Initial investment
              <input type="number" value={investment} onChange={(event) => setInvestment(event.target.value)} />
            </label>
            <label>
              Multiplier
              <input step="0.1" type="number" value={multiplier} onChange={(event) => setMultiplier(event.target.value)} />
            </label>
          </div>
          <div className="tier-list">
            {tiers.map((tier) => (
              <div key={tier.label}>
                <span>{tier.label}</span>
                <strong>{formatRupiah(tier.amount)}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="tool-panel">
          <div className="section-title compact">
            <h2>Daily Target</h2>
            <Target size={19} />
          </div>
          <label>
            Today's profit target
            <input type="number" value={target} onChange={(event) => setTarget(event.target.value)} />
          </label>
          <label>
            Running profit
            <input type="number" value={profit} onChange={(event) => setProfit(event.target.value)} />
          </label>
          <div className="progress-track">
            <div style={{ width: `${Math.min(100, (Number(profit) / Number(target || 1)) * 100)}%` }} />
          </div>
          <span className="muted-copy">{formatRupiah(profit)} / {formatRupiah(target)}</span>
        </div>
      </section>

      <section className="heatmap-section">
        <div className="section-title">
          <div>
            <span className="eyebrow">Aggregator</span>
            <h2>Trading Sentiment Heatmap</h2>
          </div>
        </div>
        {market.signals.map((item) => (
          <div className="sentiment-row" key={item.asset}>
            <div>
              <strong>{item.asset}</strong>
              <span>{item.callPercent}% Call vs {100 - item.callPercent}% Put</span>
            </div>
            <div className="sentiment-bar">
              <div className="call-bar" style={{ width: `${item.callPercent}%` }} />
              <div className="put-bar" style={{ width: `${100 - item.callPercent}%` }} />
            </div>
          </div>
        ))}
        <p className="data-note">
          Crypto data uses public Binance Spot 1-minute candles. Forex major data uses Twelve Data 1-minute candles.
          To unlock every forex pair in production, set VITE_TWELVE_DATA_API_KEY with your Twelve Data API key.
        </p>
      </section>

      {targetReached && (
        <div className="modal-backdrop">
          <div className="celebration">
            <div className="success-mark"><Check size={30} /></div>
            <h2>Target Reached!</h2>
            <p>Secure your profit and come back tomorrow.</p>
            <button className="primary-action" onClick={() => setTargetReached(false)}>Got It</button>
          </div>
        </div>
      )}
    </main>
  );
}

function SignalCard({ signal, clock, muted }) {
  const isCall = signal.action === 'CALL';
  const [copied, setCopied] = useState(false);

  async function copyAsset() {
    await navigator.clipboard.writeText(signal.asset);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <article className={`signal-card ${isCall ? 'call' : 'put'} ${muted ? 'muted-signal' : ''}`}>
      <div>
        <span className="asset-name">{signal.asset}</span>
        <span className="source-pill">{signal.market}</span>
        <span className="signal-meta">
          Execution {clock} | Expiry {signal.expiry} | Entry {formatPrice(signal.entryPrice)}
        </span>
        <span className="signal-meta">{signal.sentiment}</span>
      </div>
      <div className="signal-side">
        <span className="confidence">{signal.confidence}%</span>
        <span className="action-pill">
          {isCall ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
          {signal.action}
        </span>
        <button className="copy-button" onClick={copyAsset}>
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? 'Copied' : 'Copy Asset'}
        </button>
      </div>
      <RealCandleChart candles={signal.candles} action={signal.action} />
    </article>
  );
}

function RealCandleChart({ candles, action }) {
  if (!candles?.length) {
    return <div className="chart-empty">Waiting for market candles...</div>;
  }

  const width = 360;
  const height = 132;
  const padding = 10;
  const highs = candles.map((item) => item.high);
  const lows = candles.map((item) => item.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const range = max - min || 1;
  const candleWidth = Math.max(4, (width - padding * 2) / candles.length - 3);

  function y(price) {
    return padding + ((max - price) / range) * (height - padding * 2);
  }

  const linePoints = candles
    .map((item, index) => {
      const x = padding + index * ((width - padding * 2) / Math.max(1, candles.length - 1));
      return `${x},${y(item.close)}`;
    })
    .join(' ');

  return (
    <div className="real-chart">
      <div className="chart-topline">
        <span><TrendingUp size={14} /> Real 1m chart</span>
        <strong>{formatPrice(candles.at(-1).close)}</strong>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Real market candle chart">
        <polyline className="close-line" points={linePoints} />
        {candles.map((item, index) => {
          const x = padding + index * ((width - padding * 2) / Math.max(1, candles.length - 1));
          const green = item.close >= item.open;
          const bodyTop = y(Math.max(item.open, item.close));
          const bodyHeight = Math.max(2, Math.abs(y(item.open) - y(item.close)));
          return (
            <g key={item.openTime}>
              <line
                className={green ? 'wick-up' : 'wick-down'}
                x1={x}
                x2={x}
                y1={y(item.high)}
                y2={y(item.low)}
              />
              <rect
                className={green ? 'candle-up' : 'candle-down'}
                x={x - candleWidth / 2}
                y={bodyTop}
                width={candleWidth}
                height={bodyHeight}
                rx="1"
              />
            </g>
          );
        })}
        <line
          className={action === 'CALL' ? 'signal-guide call-guide' : 'signal-guide put-guide'}
          x1={padding}
          x2={width - padding}
          y1={y(candles.at(-1).close)}
          y2={y(candles.at(-1).close)}
        />
      </svg>
    </div>
  );
}

function AdminPanel({ db, navigate }) {
  return (
    <main className="app-shell admin-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Hidden Route /Admin</span>
          <h1>Admin Panel</h1>
          <p>Manage Stockity Trader ID activations.</p>
        </div>
        <button className="secondary-action small" onClick={() => navigate('/')}>Back</button>
      </header>

      <section className="admin-summary">
        <div><strong>{db.submissions.length}</strong><span>Total UIDs</span></div>
        <div><strong>{db.submissions.filter((item) => item.status === 'Pending').length}</strong><span>Pending</span></div>
        <div><strong>{db.submissions.filter((item) => item.status === 'Active').length}</strong><span>Active</span></div>
      </section>

      <section className="admin-list">
        {db.submissions.length === 0 ? (
          <div className="empty-state">
            <Clipboard size={26} />
            <p>No Trader ID submissions yet.</p>
          </div>
        ) : (
          db.submissions.map((item) => (
            <article className="admin-card" key={item.id}>
              <div>
                <strong>{item.email}</strong>
                <span>UID {item.traderId}</span>
                <small>{formatDate(item.createdAt)}</small>
              </div>
              <span className={`status-chip ${item.status.toLowerCase()}`}>{item.status}</span>
              <div className="admin-actions">
                <button onClick={() => setSubmissionStatus(item.id, 'Active')}><UserCheck size={15} /> Approve</button>
                <button onClick={() => setSubmissionStatus(item.id, 'Rejected')}><X size={15} /> Reject</button>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
}

function formatRupiah(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatPrice(value) {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: Number(value) >= 100 ? 2 : 4,
  }).format(Number(value) || 0);
}

createRoot(document.getElementById('root')).render(<App />);
