# Sean Alatas Trading Tools for Stockity

Mobile-first web application for Stockity trading tools lead generation. Main flow:

1. New users see the Registration Lock Screen.
2. Users register through the Stockity affiliate link.
3. Users submit their email and Trader ID / UID.
4. The submission status starts as `Pending`.
5. Admin opens `/admin`, then clicks `Approve` to set the status to `Active`.
6. The signals and tools dashboard unlocks for active UIDs.
7. Crypto signals use public Binance Spot 1-minute candles, and WIN/LOSS statistics are calculated from candle entry to candle expiry.

## Run Locally

```bash
npm install
npm run dev -- --port 5173
```

Open `http://localhost:5173/`.

## Database Setup

This prototype uses `localStorage` as a mock database so the flow can be tested immediately without credentials. Data is stored with these keys:

- `sat_stockity_tool_db_v1`
- `sat_stockity_current_uid_v1`

For production, use the Supabase schema in [database/supabase.sql](database/supabase.sql), then replace the database functions in [src/main.jsx](src/main.jsx), specifically `readDb`, `writeDb`, `upsertSubmission`, and `setSubmissionStatus`, with a Supabase client.

## Key Routes

- `/` - lock screen or dashboard depending on UID status.
- `/admin` - admin panel to approve/reject Trader IDs.

## Real Chart & Statistics

The dashboard fetches candle data from the public Binance endpoint:

```text
https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=90
```

Currently active real-data assets:

- BTC/USD
- ETH/USD
- SOL/USD
- BNB/USD
- EUR/USD
- GBP/USD
- USD/JPY
- USD/CHF
- AUD/USD
- USD/CAD

WIN/LOSS statistics are not manual numbers. The app creates historical signals from EMA, RSI, and momentum on closed candles, then evaluates the result on the next candle:

- `CALL` is counted as `WIN` if the expiry candle close is higher than the entry price.
- `PUT` is counted as `WIN` if the expiry candle close is lower than the entry price.

Forex majors use Twelve Data:

```text
https://api.twelvedata.com/time_series?symbol=EUR/USD&interval=1min&outputsize=90&apikey=demo
```

For production, create a `.env` file and add your Twelve Data API key:

```bash
VITE_TWELVE_DATA_API_KEY=your_api_key_here
```

Production note: if you want statistics to match Stockity exactly, use the official Stockity feed or a data provider that mirrors Stockity assets and candles precisely. Binance is suitable for public crypto spot data, and Twelve Data is suitable for public forex feeds, but neither represents Stockity internal OTC/IDX markets.

## Production Build

```bash
npm run build
```

## Deploy Online With Vercel

The fastest way to put this app online is Vercel free hosting.

1. Create a GitHub repository.
2. Push this project to GitHub.
3. Open `https://vercel.com`.
4. Sign in with GitHub.
5. Click `Add New Project`.
6. Import this repository.
7. Use these settings:
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
8. Add environment variables if needed:
   - `VITE_TWELVE_DATA_API_KEY`
9. Click `Deploy`.

Vercel will give you a free public URL like:

```text
https://your-project-name.vercel.app
```

Important: the current verification database still uses browser `localStorage`, so it is enough for an online demo but not enough for real user verification across devices. For real production verification, connect Supabase next.
