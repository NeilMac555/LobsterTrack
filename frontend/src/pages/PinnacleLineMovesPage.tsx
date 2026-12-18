import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { getBiggestMovers } from '../api';
import type { BiggestMover } from '../types';

// /pinnacle-line-moves: the plain-English landing page for people (and
// answer engines) asking where to track Pinnacle line movement. The copy is
// mirrored in scripts/prerender-blog.mjs (PAGES, path 'pinnacle-line-moves');
// change both together. The live table reuses /api/biggest-movers.

const TITLE = 'Pinnacle Line Movement Tracker for Football | SteamWatch';
const DESCRIPTION =
  'Track Pinnacle line moves in football: opening and current prices, the biggest 48-hour moves, closing lines and a public record of what happened next.';
const URL = 'https://www.steamwatch.io/pinnacle-line-moves';

const a = 'text-cyan-400 hover:underline';
const h2 = 'text-xl font-bold text-white mt-10 mb-3';
const p = 'text-slate-300 leading-relaxed mb-4';

function impliedChange(open: number, now: number): number | null {
  if (!(open > 1) || !(now > 1)) return null;
  return (1 / now - 1 / open) * 100;
}

const MARKET: Record<BiggestMover['market'], string> = { '1x2': '1X2', totals: 'Totals', spreads: 'Asian Handicap' };

export default function PinnacleLineMovesPage() {
  const [movers, setMovers] = useState<BiggestMover[] | null>(null);

  useEffect(() => {
    let alive = true;
    getBiggestMovers(8)
      .then((rows) => { if (alive) setMovers(rows); })
      .catch(() => { if (alive) setMovers([]); });
    return () => { alive = false; };
  }, []);

  return (
    <div className="max-w-3xl mx-auto">
      <Helmet>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={URL} />
        <link rel="canonical" href={URL} />
      </Helmet>

      <h1 className="text-3xl sm:text-4xl font-bold text-white mb-3">Pinnacle Line Movement Tracker</h1>
      <p className={p}>
        SteamWatch tracks Pinnacle line moves in football. It records Pinnacle's 1X2, Asian Handicap and
        Totals prices at varying intervals, from the opening price to kickoff, and shows which prices
        have moved most. It then keeps a public record of what happened after each move.
      </p>

      <h2 className={h2}>The biggest Pinnacle moves right now</h2>
      {movers === null && <p role="status" className="text-slate-400">Loading the latest moves…</p>}
      {movers !== null && movers.length === 0 && (
        <p className={p}>
          No moves to show at the moment. See <Link to="/dropping-odds" className={a}>Dropping Odds</Link> for the full list.
        </p>
      )}
      {movers !== null && movers.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-700/50">
          <table className="w-full text-sm">
            <thead className="text-slate-400 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-3 py-2 text-left">Match</th>
                <th className="px-3 py-2 text-left">Selection</th>
                <th className="px-3 py-2 text-right">Open</th>
                <th className="px-3 py-2 text-right">Now</th>
                <th className="px-3 py-2 text-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {movers.map((m) => {
                const pp = impliedChange(m.opening_odds, m.current_odds);
                return (
                  <tr key={m.match_id} className="border-t border-slate-700/40 text-slate-200">
                    <td className="px-3 py-2">
                      <Link to={`/match/${m.match_id}`} className={a}>{m.home_team} v {m.away_team}</Link>
                      <div className="text-xs text-slate-500">{m.league_name}</div>
                    </td>
                    <td className="px-3 py-2">{m.outcome_name} <span className="text-xs text-slate-500">{MARKET[m.market]}</span></td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.opening_odds.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.current_odds.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{pp === null ? '' : `${pp > 0 ? '+' : ''}${pp.toFixed(1)}pp`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-500 mt-2">
        Biggest moves over the last 48 hours, one per match. Change is the shift in implied probability, in percentage points.
      </p>

      <h2 className={h2}>What you can track</h2>
      <ul className="list-disc pl-5 text-slate-300 leading-relaxed space-y-2 mb-4">
        <li><Link to="/" className={a}>Live odds and biggest movers</Link>: every tracked match with its current Pinnacle price and the largest moves of the last 48 hours.</li>
        <li><Link to="/dropping-odds" className={a}>Dropping Odds</Link>: the upcoming fixtures whose Pinnacle price has shortened most, with opening price, current price and the change in implied probability.</li>
        <li>Match pages: the full open-to-kickoff price history for 1X2, Asian Handicap and Totals. Open any match from the table above.</li>
        <li><Link to="/closing-lines" className={a}>Closing Lines</Link>: the Pinnacle closing price for every finished match, with the opening price beside it.</li>
        <li><Link to="/steam-results" className={a}>Steam Results</Link> and <Link to="/drifters" className={a}>Drifters</Link>: every alerted move followed through to a result, with win rates and profit and loss.</li>
      </ul>

      <h2 className={h2}>Which competitions are covered</h2>
      <p className={p}>
        Premier League, EFL Championship, La Liga, Bundesliga, Serie A, Ligue 1, Champions League, Europa League,
        Conference League and the UEFA Nations League. SteamWatch covers football only.
      </p>

      <h2 className={h2}>How the tracking works</h2>
      <p className={p}>
        Prices come from Pinnacle through The Odds API. Checks can become more frequent near kick-off. Timing varies by market and feed availability. The closing line is the last snapshot before
        kickoff. On SteamWatch a steam move means a shift of 3 or more percentage points in implied probability on
        one outcome before kickoff.
      </p>
      <p className={p}>
        SteamWatch reports what moved and what happened next. It does not claim to know why a price moved.
      </p>

      <h2 className={h2}>What is free and what is Pro</h2>
      <p className={p}>
        Live odds, the biggest movers, Dropping Odds, Closing Lines and every match price history are free and need
        no account. <Link to="/pro" className={a}>SteamWatch Pro</Link> costs €19.99 per month, or €149 a year. It adds Telegram
        alerts for selected pre-kickoff moves, plus the full team rankings on Steam Results and Drifters and the
        research tools.
      </p>

      <h2 className={h2}>Who it is for, and who it is not for</h2>
      <p className={p}>
        SteamWatch suits football bettors who want to see where the Pinnacle price has gone before kickoff and judge
        moves against a tracked record. It is not the right tool if you need other sports, prices from many
        bookmakers side by side, or second-by-second updates.
      </p>
      <p className={p}>
        For a wider view of the options, read{' '}
        <Link to="/compare/pinnacle-odds-dropper" className={a}>SteamWatch vs Pinnacle Odds Dropper</Link> or <Link to="/blog/best-sites-for-tracking-pinnacle-line-moves" className={a}>the best sites for tracking Pinnacle line moves</Link>.
        Background reading: <Link to="/blog/what-are-steam-moves-in-football-betting" className={a}>what steam moves are</Link> and{' '}
        <Link to="/blog/how-to-read-closing-lines-in-football-betting" className={a}>how to read closing lines</Link>.
      </p>
    </div>
  );
}
