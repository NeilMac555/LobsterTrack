import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import PaywallOverlay from '../components/PaywallOverlay';
import LeagueLogo from '../components/LeagueLogo';
import { LEAGUE_CONFIG } from '../types';

type WindowKey = '12h' | '24h' | 'open';

interface WindowStats { matches: number; for: number; against: number; net: number }
interface TeamRow {
  team: string;
  league: string;
  matches: number;
  windows: Record<WindowKey, WindowStats>;
  roi: number | null;
  roi_matches: number;
  wins: number;
  goals_matches: number;
  goals_over: number;
  goals_under: number;
}
interface Fixture {
  match_id: string;
  league: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  home_odds: number;
  draw_odds: number;
  away_odds: number;
  goals_lean: 'over' | 'under' | null;
}
interface SteamMapData {
  season: string;
  as_of: string;
  leagues: { key: string; name: string }[];
  matches: number;
  teams: TeamRow[];
  upcoming: Fixture[];
}

const WINDOW_LABELS: Record<WindowKey, string> = {
  '12h': 'Last 12 hours',
  '24h': 'Last 24 hours',
  open: 'Since opening price',
};

const GREEN = '#22c55e';
const RED = '#ef4444';
const GREY = '#94a3b8';

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const netColor = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-slate-400');

interface Point { x: number; y: number; net: number; team: string; row: TeamRow; label: boolean }

function Dot(props: { cx?: number; cy?: number; payload?: Point }) {
  const { cx, cy, payload } = props;
  if (cx == null || cy == null || !payload) return null;
  const color = payload.net > 0 ? GREEN : payload.net < 0 ? RED : GREY;
  const left = payload.net < 0;
  return (
    <g>
      <circle cx={cx} cy={cy} r={5.5} fill={color} stroke="#0f172a" strokeWidth={1.5} />
      {payload.label && (
        <text
          x={cx + (left ? -9 : 9)} y={cy + 4} textAnchor={left ? 'end' : 'start'}
          fontSize={11} fontWeight={600} fill="#e2e8f0" stroke="#0f172a" strokeWidth={3} paintOrder="stroke"
        >
          {payload.team}
        </text>
      )}
    </g>
  );
}

function MapTooltip({ active, payload, win }: { active?: boolean; payload?: { payload: Point }[]; win: WindowKey }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload.row;
  const w = r.windows[win];
  return (
    <div className="bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-xs shadow-xl">
      <div className="text-white font-semibold mb-1">{r.team}</div>
      <div className="text-slate-300 font-mono">
        Steamed for <span className="text-emerald-400">{w.for}</span>, against <span className="text-red-400">{w.against}</span> ({w.matches} matches)
      </div>
      {r.roi !== null && (
        <div className="text-slate-300 font-mono">ROI at the close: <span className={netColor(r.roi)}>{signed(r.roi)}%</span></div>
      )}
      <div className="text-slate-300 font-mono">Goals line: over {r.goals_over}, under {r.goals_under}</div>
    </div>
  );
}

function TeamRecord({ row, win }: { row?: TeamRow; win: WindowKey }) {
  if (!row) return <span className="text-slate-600">no record yet</span>;
  const w = row.windows[win];
  return (
    <span className="font-mono tabular-nums">
      <span className="text-emerald-400">{w.for}</span>
      <span className="text-slate-600"> for · </span>
      <span className="text-red-400">{w.against}</span>
      <span className="text-slate-600"> against</span>
    </span>
  );
}

export default function SteamMapPage() {
  const { isSubscribed, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const league = searchParams.get('league');
  const [win, setWin] = useState<WindowKey>('12h');
  const [data, setData] = useState<SteamMapData | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isSubscribed || !token) return;
    const c = new AbortController();
    fetch('/api/steam-map', { signal: c.signal, headers: { Authorization: `Bearer ${token}` } })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(setData)
      .catch((e) => { if (e.name !== 'AbortError') setError(true); });
    return () => c.abort();
  }, [isSubscribed, token, attempt]);

  const teams = useMemo(
    () => (data ? data.teams.filter((t) => !league || t.league === league) : []),
    [data, league],
  );
  const byTeam = useMemo(() => new Map((data?.teams ?? []).map((t) => [`${t.league}|${t.team}`, t])), [data]);

  const points = useMemo<Point[]>(() => {
    const rows = teams.filter((t) => t.roi !== null && t.windows[win].matches > 0);
    // With every league on one chart, name only the teams at the edges.
    const edge = league ? 0 : Math.max(3, ...rows.map((t) => Math.abs(t.windows[win].net))) - 1;
    return rows.map((t, i) => {
      const net = t.windows[win].net;
      // Many teams share a whole-number score, so spread them a little sideways.
      const spread = league ? ((i % 5) - 2) * 0.05 : ((i * 37) % 11 - 5) * 0.035;
      return { x: net + spread, y: t.roi as number, net, team: t.team, row: t, label: !!league || Math.abs(net) >= edge || Math.abs(t.roi as number) >= 90 };
    });
  }, [teams, win, league]);

  const xMax = Math.max(3, ...points.map((p) => Math.abs(p.net))) + 1;
  const yVals = points.map((p) => p.y);
  const yMin = Math.floor((Math.min(-40, ...yVals) - 15) / 25) * 25;
  const yMax = Math.ceil((Math.max(40, ...yVals) + 15) / 25) * 25;

  const priceTable = useMemo(
    () => [...teams].sort((a, b) => b.windows[win].net - a.windows[win].net || (b.roi ?? -999) - (a.roi ?? -999)),
    [teams, win],
  );
  const goalsTable = useMemo(
    () => teams.filter((t) => t.goals_matches > 0)
      .sort((a, b) => (b.goals_over - b.goals_under) - (a.goals_over - a.goals_under)),
    [teams],
  );
  const fixtures = useMemo(() => (data ? data.upcoming.filter((f) => !league || f.league === league) : []), [data, league]);

  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-md font-mono text-[11px] uppercase tracking-[0.1em] font-semibold transition-colors border ${
      active ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:bg-slate-700/60 hover:text-white'
    }`;
  const th = 'px-3 py-2 text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500 font-semibold';

  return (
    <div>
      <Helmet>
        <title>Team Steam Map: Who Gets Backed, Who Drifts | SteamWatch</title>
        <meta name="description" content="Which football teams the market keeps backing and which keep drifting before kickoff, with the return at the closing price and the goals lines that move. Top five leagues." />
        <meta property="og:title" content="Team Steam Map | SteamWatch" />
        <meta property="og:description" content="Which football teams the market keeps backing and which keep drifting before kickoff. Top five leagues, updated daily." />
        <meta property="og:url" content="https://www.steamwatch.io/steam-map" />
        <link rel="canonical" href="https://www.steamwatch.io/steam-map" />
      </Helmet>

      <div className="mb-6 sm:mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-1 h-8 sm:h-10 rounded-full bg-gradient-to-b from-cyan-400 to-cyan-600 flex-shrink-0" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Team Steam Map</h1>
            <p className="text-slate-500 text-[10px] sm:text-xs mt-0.5 font-mono uppercase tracking-[0.12em]">
              Who gets backed &middot; who drifts &middot; top five leagues
            </p>
          </div>
        </div>
      </div>

      <div className="mb-6 text-sm text-slate-400 space-y-2 max-w-3xl">
        <p>Some teams are backed week after week. Others keep drifting. The Team Steam Map counts both for every club in the top five leagues this season, and sets them against what backing that club at the Pinnacle closing price has returned.</p>
        <p>Use it to get ahead of a move. If a team's price usually shortens, the early price is the one to take. If it usually drifts, waiting has paid. The same goes for goals lines that keep rising or falling.</p>
      </div>

      {!isSubscribed && (
        <PaywallOverlay
          title="Unlock the Team Steam Map"
          description="See which teams the market keeps backing and opposing, the goals lines that keep moving, and this week's fixtures with both teams' records beside them. Included with SteamWatch Pro."
        />
      )}

      {isSubscribed && error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
          <p className="text-red-400">Could not load the Team Steam Map.</p>
          <button onClick={() => { setError(false); setAttempt((n) => n + 1); }} className="text-cyan-400 underline mt-3">Try again</button>
        </div>
      )}

      {isSubscribed && !data && !error && (
        <div className="flex items-center justify-center h-64 gap-3">
          <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-400">Loading the Team Steam Map...</span>
        </div>
      )}

      {isSubscribed && data && <>
        <div className="flex flex-wrap gap-1.5 mb-3">
          <button onClick={() => setSearchParams({})} className={chip(!league)}>All</button>
          {data.leagues.map((l) => (
            <button key={l.key} onClick={() => setSearchParams({ league: l.key })} className={chip(league === l.key) + ' flex items-center gap-1.5'} title={l.name}>
              <LeagueLogo sportKey={l.key} size="sm" />
              <span className="hidden sm:inline">{LEAGUE_CONFIG[l.key]?.shortName ?? l.name}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mb-4 sm:mb-6">
          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500 mr-1">Price move</span>
          {(Object.keys(WINDOW_LABELS) as WindowKey[]).map((w) => (
            <button key={w} onClick={() => setWin(w)} className={chip(win === w)}>{WINDOW_LABELS[w]}</button>
          ))}
        </div>

        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/60 p-3 sm:p-5 mb-6 sm:mb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
            <h2 className="text-white font-semibold">Steamed for, steamed against</h2>
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500">
              {data.season} &middot; {data.matches} matches &middot; updated {new Date(data.as_of).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </span>
          </div>
          <div className="h-[420px] sm:h-[520px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 24, bottom: 28, left: 4 }}>
                <CartesianGrid stroke="#1e293b" />
                <XAxis
                  type="number" dataKey="x" domain={[-xMax, xMax]} allowDecimals={false}
                  ticks={Array.from({ length: 2 * xMax + 1 }, (_, i) => i - xMax)}
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  tickFormatter={signed} stroke="#334155"
                  label={{ value: '← steamed against · net moves · steamed for →', position: 'bottom', offset: 8, fill: '#94a3b8', fontSize: 11 }}
                />
                <YAxis
                  type="number" dataKey="y" domain={[yMin, yMax]}
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  tickFormatter={(v: number) => `${signed(v)}%`} stroke="#334155" width={52}
                />
                <ReferenceLine x={0} stroke="#475569" />
                <ReferenceLine y={0} stroke="#475569" />
                <Tooltip cursor={false} content={<MapTooltip win={win} />} />
                <Scatter data={points} shape={<Dot />} isAnimationActive={false} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Across: matches where the team's price shortened, minus matches where it lengthened. A move counts when the team's implied chance changed by 3 points or more. Up: return from backing the team in every match at the Pinnacle closing price, 1 unit a match. Each team has played few matches so far, so read the return with care.
          </p>
        </div>

        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/60 p-4 sm:p-5 mb-6 sm:mb-8">
          <h2 className="text-white font-semibold mb-3">How to read this chart</h2>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm text-slate-400 mb-4">
            <p><span className="text-slate-200 font-medium">Left to right.</span> The further right a team sits, the more often its price has shortened before kickoff. The further left, the more often it has drifted. Teams in the middle have moved both ways, or hardly at all.</p>
            <p><span className="text-slate-200 font-medium">Bottom to top.</span> The higher a team sits, the more you would have made backing it in every match at the closing price. Below the middle line is a loss.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 mb-4">
            {[
              { tag: 'Top left', title: 'Drifting and winning', color: 'text-red-300', border: 'border-red-500/30',
                text: 'The market keeps going against them and so far they have proved it wrong. If you fancy them, waiting has given a bigger price near kickoff.' },
              { tag: 'Top right', title: 'Backed and winning', color: 'text-emerald-300', border: 'border-emerald-500/30',
                text: 'The money keeps coming and so far the results have followed. If you fancy them, take the early price before it goes.' },
              { tag: 'Bottom left', title: 'Drifting and losing', color: 'text-red-300', border: 'border-red-500/30',
                text: 'The market keeps opposing them and so far it has been right to.' },
              { tag: 'Bottom right', title: 'Backed and losing', color: 'text-emerald-300', border: 'border-emerald-500/30',
                text: 'The money keeps coming but the results have not followed. Think twice before following a move on these.' },
            ].map((q) => (
              <div key={q.tag} className={`rounded-xl border ${q.border} bg-slate-900/40 px-3 py-2.5`}>
                <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-slate-500">{q.tag}</div>
                <div className={`font-semibold text-sm ${q.color}`}>{q.title}</div>
                <p className="text-xs text-slate-400 mt-1">{q.text}</p>
              </div>
            ))}
          </div>
          <div className="text-sm text-slate-400 space-y-2">
            <p><span className="text-slate-200 font-medium">The price move buttons.</span> Last 12 hours and last 24 hours show late money. Since opening price compares kickoff with where the price started, which picks up teams that are backed early in the week.</p>
            <p><span className="text-slate-200 font-medium">Which side to trust.</span> How often a team is backed or drifts is the steadier of the two. The return is from a small number of matches per team, and one big-priced winner can move it a long way.</p>
          </div>
        </div>

        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/60 overflow-hidden mb-6 sm:mb-8">
          <div className="px-4 py-3 border-b border-slate-700/60">
            <h2 className="text-white font-semibold">This week's fixtures</h2>
            <p className="text-xs text-slate-500 mt-0.5">Each team's record of price moves this season, and fixtures where both teams' goals lines keep moving the same way.</p>
          </div>
          {fixtures.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">No fixtures priced up in the next seven days.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-slate-700/60">
                    <th className={th}>Kickoff</th><th className={th}>Match</th><th className={th}>Price now</th>
                    <th className={th}>Home record</th><th className={th}>Away record</th><th className={th}>Goals</th>
                  </tr>
                </thead>
                <tbody>
                  {fixtures.map((f) => (
                    <tr key={f.match_id} className="border-b border-slate-700/30 hover:bg-slate-700/20">
                      <td className="px-3 py-2 text-slate-400 font-mono text-xs whitespace-nowrap">
                        {new Date(f.commence_time).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <Link to={`/match/${f.match_id}`} className="text-white hover:text-cyan-300">{f.home_team} v {f.away_team}</Link>
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {f.home_odds.toFixed(2)} · {f.draw_odds.toFixed(2)} · {f.away_odds.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap"><TeamRecord row={byTeam.get(`${f.league}|${f.home_team}`)} win={win} /></td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap"><TeamRecord row={byTeam.get(`${f.league}|${f.away_team}`)} win={win} /></td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {f.goals_lean ? (
                          <span className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase tracking-[0.1em] font-semibold border ${
                            f.goals_lean === 'over' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'
                          }`}>
                            Leans {f.goals_lean}
                          </span>
                        ) : <span className="text-slate-600">-</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-2 gap-6 sm:gap-8 mb-6 sm:mb-8">
          <div className="bg-slate-800/80 rounded-2xl border border-slate-700/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700/60">
              <h2 className="text-white font-semibold">Match odds</h2>
              <p className="text-xs text-slate-500 mt-0.5">{WINDOW_LABELS[win]} before kickoff.</p>
            </div>
            <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-800">
                  <tr className="text-left border-b border-slate-700/60">
                    <th className={th}>Team</th><th className={th + ' text-right'}>Played</th><th className={th + ' text-right'}>For</th>
                    <th className={th + ' text-right'}>Against</th><th className={th + ' text-right'}>Net</th><th className={th + ' text-right'}>ROI</th>
                  </tr>
                </thead>
                <tbody>
                  {priceTable.map((t) => {
                    const w = t.windows[win];
                    return (
                      <tr key={`${t.league}|${t.team}`} className="border-b border-slate-700/30">
                        <td className="px-3 py-2 text-white whitespace-nowrap">{t.team}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-400">{w.matches}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-400">{w.for}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-red-400">{w.against}</td>
                        <td className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${netColor(w.net)}`}>{signed(w.net)}</td>
                        <td className={`px-3 py-2 text-right font-mono tabular-nums ${t.roi === null ? 'text-slate-600' : netColor(t.roi)}`}>
                          {t.roi === null ? '-' : `${signed(t.roi)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-slate-800/80 rounded-2xl border border-slate-700/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700/60">
              <h2 className="text-white font-semibold">Goals lines</h2>
              <p className="text-xs text-slate-500 mt-0.5">Matches where the goals line rose or fell between the opening price and kickoff.</p>
            </div>
            <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-800">
                  <tr className="text-left border-b border-slate-700/60">
                    <th className={th}>Team</th><th className={th + ' text-right'}>Played</th><th className={th + ' text-right'}>Over</th>
                    <th className={th + ' text-right'}>Under</th><th className={th + ' text-right'}>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {goalsTable.map((t) => (
                    <tr key={`${t.league}|${t.team}`} className="border-b border-slate-700/30">
                      <td className="px-3 py-2 text-white whitespace-nowrap">{t.team}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-400">{t.goals_matches}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-400">{t.goals_over}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-red-400">{t.goals_under}</td>
                      <td className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${netColor(t.goals_over - t.goals_under)}`}>{signed(t.goals_over - t.goals_under)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 max-w-3xl">
          Prices are Pinnacle 1X2 and goals lines for the Premier League, La Liga, Serie A, Bundesliga and Ligue 1. This is a record of how prices have moved. It says nothing about why they moved, and past movement is no guarantee of future movement.
        </p>
      </>}
    </div>
  );
}
