import { SharpSideSoccerContextLink } from '../components/SharpSideSoccer';
import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import { getBiggestMovers, getSteamResults } from '../api';
import type { BiggestMover } from '../types';

// /dropping-odds — the client-rendered twin of
// backend/app/services/dropping_odds_page.py, which server-renders the same
// intro and table into the document for crawlers. Keep the copy identical
// in both places.

const TITLE = 'Dropping Odds Today: Football Odds Tracker | SteamWatch';
const DESCRIPTION =
  'Track dropping football odds at Pinnacle. Compare 48-hour price moves, implied-probability changes and full match charts across European leagues.';

const MARKET_LABEL: Record<string, string> = { '1x2': '1X2', totals: 'Totals', spreads: 'Asian handicap' };

function impliedChange(open: number, now: number): number | null {
  if (!open || !now) return null;
  return 100 / now - 100 / open;
}

function kickoffUtc(iso: string): string {
  const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`);
  const day = d.getUTCDate();
  const month = d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${hh}:${mm} UTC`;
}

// /dropping-odds/<league>: title and commentary come from the backend
// (GET /api/fixtures/dropping-odds/<slug>), which builds them once for both
// the server-rendered page and this one.
interface LeagueContent {
  slug: string;
  sport_key: string;
  name: string;
  h1: string;
  title: string;
  description: string;
  paragraphs: { heading: string | null; html: string }[];
  leagues: { slug: string; name: string }[];
}

const LEAGUES_FALLBACK: [string, string][] = [
  ['premier-league', 'Premier League'], ['championship', 'EFL Championship'], ['la-liga', 'La Liga'],
  ['bundesliga', 'Bundesliga'], ['ligue-1', 'Ligue 1'], ['serie-a', 'Serie A'],
  ['champions-league', 'Champions League'], ['europa-league', 'Europa League'], ['conference-league', 'Conference League'],
];

// Keyed by league so moving between league pages starts from a clean state.
export default function DroppingOddsPage() {
  const { league } = useParams();
  return <DroppingOdds key={league ?? 'all'} league={league} />;
}

function DroppingOdds({ league }: { league?: string }) {
  const [content, setContent] = useState<LeagueContent | null>(null);
  const [missing, setMissing] = useState(false);
  const [movers, setMovers] = useState<BiggestMover[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [record, setRecord] = useState<string>("The season's record of every logged steam move is on Steam Results.");

  useEffect(() => {
    let cancelled = false;
    let sportKey: string | undefined;
    let ready = !league;
    let refreshing = false;
    const refresh = async () => {
      if (!ready || refreshing) return;
      refreshing = true;
      try {
        const rows = await getBiggestMovers(50, sportKey);
        if (cancelled) return;
        setMovers([...rows].sort((a, b) => (impliedChange(b.opening_odds, b.current_odds) ?? 0) - (impliedChange(a.opening_odds, a.current_odds) ?? 0)));
        setCheckedAt(new Date());
        setError(null);
      } catch {
        if (!cancelled) setError('Could not refresh prices. Any rows shown are from the last successful check.');
      } finally { refreshing = false; }
    };
    if (league) {
      fetch(`/api/fixtures/dropping-odds/${encodeURIComponent(league)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('missing'))))
        .then((c: LeagueContent) => {
          if (cancelled) return;
          setContent(c);
          sportKey = c.sport_key;
          ready = true;
          refresh();
        })
        .catch(() => { if (!cancelled) setMissing(true); });
    } else {
      refresh();
      getSteamResults({ limit: 1 }).then((r) => {
        if (cancelled || !r.total_moves) return;
        const roi = r.roi_percent ?? 0;
        setRecord(`So far in ${r.season_label ?? 'this season'} SteamWatch has recorded ${r.total_moves} settled team steam moves: ${(r.win_rate ?? 0).toFixed(1)}% won. Flat 1u at each selection's largest recorded qualifying move price returned ${roi > 0 ? '+' : ''}${roi.toFixed(1)}%. This is a descriptive movement record, not Telegram alert performance.`);
      }).catch(() => {});
    }
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 300_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [league]);

  const leagueLinks = (content?.leagues.map((l) => [l.slug, l.name] as [string, string]) ?? LEAGUES_FALLBACK).filter(([s]) => s !== league);
  const byCompetition = (
    <>
      <h2 className="text-lg font-bold text-white mt-8 mb-2">Dropping odds by competition</h2>
      <p className="text-sm text-slate-300 max-w-[72ch]">
        {leagueLinks.map(([s, n], i) => (
          <span key={s}>{i > 0 && ' · '}<Link to={`/dropping-odds/${s}`} className="text-cyan-400 hover:underline">{n}</Link></span>
        ))}
      </p>
    </>
  );
  const table = (
    <>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      {movers && movers.length === 0 && (
        <p className="text-slate-400 text-sm">
          No price has dropped by more than a fraction of a point in the last 48 hours. The table fills as fixtures are listed and prices move.
        </p>
      )}
      {movers && movers.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-slate-700/50">
          <table className="w-full text-[13px] font-mono">
            <thead className="bg-slate-800/60 text-slate-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="text-left px-3 py-2">Kickoff</th>
                <th className="text-left px-3 py-2">Match</th>
                <th className="text-left px-3 py-2">Competition</th>
                <th className="text-left px-3 py-2">Selection</th>
                <th className="text-right px-3 py-2">From</th>
                <th className="text-right px-3 py-2">Now</th>
                <th className="text-right px-3 py-2">Implied change</th>
              </tr>
            </thead>
            <tbody>
              {movers.map((m) => {
                const pp = impliedChange(m.opening_odds, m.current_odds);
                return (
                  <tr key={m.match_id} className="border-t border-slate-700/40 text-slate-200">
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{kickoffUtc(m.commence_time)}</td>
                    <td className="px-3 py-2">
                      <Link to={`/match/${m.match_id}`} className="text-cyan-400 hover:underline">
                        {m.home_team} v {m.away_team}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-slate-400">{m.league_name}</td>
                    <td className="px-3 py-2">
                      {m.outcome_name} <span className="text-slate-500">({MARKET_LABEL[m.market] ?? m.market})</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.opening_odds.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.current_odds.toFixed(2)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${pp !== null && pp > 0.05 ? 'text-red-400' : ''}`}>
                      {pp === null ? '—' : `${pp > 0 ? '+' : ''}${pp.toFixed(1)}pp`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  if (league) {
    if (missing) {
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Helmet><meta name="robots" content="noindex" /></Helmet>
          <h1 className="text-2xl font-bold text-white mb-2">Competition not found</h1>
          <p className="text-slate-300 text-sm">
            See <Link to="/dropping-odds" className="text-cyan-400 hover:underline">Dropping Odds Today</Link> for every competition.
          </p>
        </div>
      );
    }
    if (!content) return <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-slate-500 text-sm font-mono">Loading</div>;
    const url = `https://www.steamwatch.io/dropping-odds/${content.slug}`;
    const [lead, ...rest] = content.paragraphs;
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Helmet>
          <title>{content.title}</title>
          <meta name="description" content={content.description} />
          <link rel="canonical" href={url} />
          <meta property="og:title" content={content.title} />
          <meta property="og:description" content={content.description} />
          <meta property="og:url" content={url} />
        </Helmet>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-2">{content.h1}</h1>
        <p className="text-xs text-slate-500 font-mono mb-4">
          {movers ? `${movers.length} fixtures with a shortening price` : error ? 'Prices unavailable' : 'Loading'} · Pinnacle prices via The Odds API
        </p>
        <p className="max-w-[72ch] text-slate-200 text-[15px] leading-relaxed" dangerouslySetInnerHTML={{ __html: lead.html }} />
        <h2 className="text-lg font-bold text-white mt-8 mb-3">Biggest {content.name} drops in the last 48 hours</h2>
        {table}
        <p className="text-xs text-slate-500 mt-3 max-w-[72ch]">
          From is the opening price, or the price 48 hours ago for matches listed earlier than that. Implied change is in percentage points, largest first; positive means the price shortened.
        </p>
        <div className="league-copy max-w-[72ch] text-slate-300 text-[15px] leading-relaxed">
          {rest.map((p) => (
            <div key={p.heading ?? 'lead'}>
              <h2 className="text-lg font-bold text-white mt-8 mb-2">{p.heading}</h2>
              <p className="[&_a]:text-cyan-400 [&_a:hover]:underline" dangerouslySetInnerHTML={{ __html: p.html }} />
            </div>
          ))}
        </div>
        {byCompetition}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <Helmet>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link rel="canonical" href="https://www.steamwatch.io/dropping-odds" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content="https://www.steamwatch.io/dropping-odds" />
      </Helmet>

      <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-2">Dropping Odds Today</h1>
      <p className="text-xs text-slate-500 font-mono mb-4">
        {movers ? `${movers.length} fixtures with a shortening price` : error ? 'Prices unavailable' : 'Loading'} · Pinnacle prices via The Odds API
      </p>

      <p className="text-sm text-slate-300 max-w-[72ch] mb-4">Track football prices shortening at Pinnacle. Compare the latest quote with its 48-hour reference, then open a match to see when the move happened.</p>
      <p className="text-xs text-slate-400 mb-3">Refreshes every five minutes while this page is visible.{checkedAt && ` Last checked ${checkedAt.toLocaleTimeString('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })} UTC.`} This is the page check time, not the age of every quote.</p>
      <h2 className="text-lg font-bold text-white mt-8 mb-3">Biggest drops in the last 48 hours</h2>
      {table}
      <p className="text-xs text-slate-500 mt-3 max-w-[72ch]">
        From is the opening price, or the price 48 hours ago for matches listed earlier than that.
      </p>
      <p className="text-xs text-slate-500 mt-1 max-w-[72ch]">
        Implied change is in percentage points, largest first; positive means the price shortened. Each match links to its full open-to-kickoff price history.
      </p>

      <p className="text-sm text-slate-300 max-w-[72ch] mt-4 mb-6">A shortening price shows market movement; it does not identify who bet or prove a profitable edge. Compare like-for-like lines and check the current available price.</p>
      <div className="prose-sw max-w-[72ch] text-slate-300 text-[15px] leading-relaxed space-y-3">
        <p className="text-slate-200">
          Dropping odds are prices that have shortened since they opened. The table lists the upcoming fixtures whose
          Pinnacle price has dropped most over the last 48 hours, with the opening price, the current price and the change in
          implied probability.
        </p>
        <h2 className="text-lg font-bold text-white pt-3">How SteamWatch measures a drop</h2>
        <p>
          SteamWatch records Pinnacle's 1X2, Asian handicap and totals prices, with more frequent collection near
          kickoff. For each upcoming match it compares the current price with the price 48 hours earlier, or with the opening
          price for matches listed more recently, and shows the selection that shortened most across the 1X2 and totals
          markets. The change is given in implied-probability points: 100 divided by the price, now minus then. A move from
          2.00 to 1.80 raises implied probability from 50% to 55.6%: +5.6 percentage points, a 10% fall in decimal odds.
        </p>
        <h2 className="text-lg font-bold text-white pt-3">Steamers and drifters</h2>
        <p>
          SteamWatch logs a drop of 3 percentage points or more before kickoff as a steamer and follows it to the result on{' '}
          <Link to="/steam-results" className="text-cyan-400 hover:underline">Steam Results</Link>.
          The opposite move, a price that lengthens, is a drifter, and those are tracked on <Link to="/drifters" className="text-cyan-400 hover:underline">Drifters</Link>.
          {' '}{record}
        </p>
        <p>
          Background: <Link to="/blog/what-are-steam-moves-in-football-betting" className="text-cyan-400 hover:underline">what steam moves are</Link>,{' '}
          <Link to="/blog/what-is-a-drifter-in-football-betting" className="text-cyan-400 hover:underline">what a drifter is</Link> and{' '}
          <Link to="/blog/how-to-read-closing-lines-in-football-betting" className="text-cyan-400 hover:underline">how to read closing lines</Link>.
        </p>
      </div>

      <SharpSideSoccerContextLink placement="dropping-odds" />


      {byCompetition}

      <h2 className="text-lg font-bold text-white mt-8 mb-2">More on SteamWatch</h2>
      <ul className="list-disc pl-5 text-slate-300 text-sm space-y-1">
        <li><Link to="/" className="text-cyan-400 hover:underline">Live odds and biggest movers by league</Link></li>
        <li><Link to="/steam-results" className="text-cyan-400 hover:underline">Steam Results: how detected steam moves have performed</Link></li>
        <li><Link to="/drifters" className="text-cyan-400 hover:underline">Drifters: prices that lengthened before kickoff</Link></li>
        <li><Link to="/closing-lines" className="text-cyan-400 hover:underline">Closing Lines: the Pinnacle close for every finished match</Link></li>
      </ul>
    </div>
  );
}
