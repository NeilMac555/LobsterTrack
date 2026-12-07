import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTelegramResults } from '../api';
import { useAuth } from '../contexts/AuthContext';
import type { SteamResultsData } from '../types';
import { track } from '../utils/track';

type Placement = 'match' | 'dropping-odds' | 'closing-lines';

const EVENT: Record<Placement, string> = {
  match: 'CTA: Match Page',
  'dropping-odds': 'CTA: Dropping Odds',
  'closing-lines': 'CTA: Closing Lines',
};

// One request per page load, shared by every bar on the page.
let recordRequest: Promise<SteamResultsData> | null = null;

function signed(value: number, digits: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;
}

/** A single-row pitch for Pro, shown to visitors who are not members. */
export default function ProBar({ placement }: { placement: Placement }) {
  const { isSubscribed, isLoading } = useAuth();
  const alerts = placement !== 'closing-lines';
  const [record, setRecord] = useState<SteamResultsData | null>(null);

  useEffect(() => {
    if (!alerts || isSubscribed) return;
    let cancelled = false;
    recordRequest ??= getTelegramResults(1);
    recordRequest.then((data) => { if (!cancelled) setRecord(data); }).catch(() => { recordRequest = null; });
    return () => { cancelled = true; };
  }, [alerts, isSubscribed]);

  if (isLoading || isSubscribed) return null;

  const hasRecord = record != null && record.total_moves > 0 && record.profit_units != null && record.roi_percent != null;
  const title = alerts ? 'Get moves like this on Telegram before kickoff.' : 'Researching a match? Pro has more.';
  const body = alerts
    ? hasRecord
      ? `Pro members get selected Pinnacle moves as Telegram alerts. Record so far: ${record.total_moves} settled alerts, ${signed(record.profit_units!, 2)} units, ${signed(record.roi_percent!, 1)}% ROI.`
      : 'Pro members get selected Pinnacle moves as Telegram alerts.'
    : 'Form Lab, team rankings, rolling xG and model results. €19.99 a month, or €149 a year.';

  return (
    <aside aria-label="SteamWatch Pro" className="my-5 flex flex-col gap-3 rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 to-slate-800/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-bold text-white">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{body}</p>
      </div>
      <div className="flex flex-shrink-0 items-center gap-3">
        {!alerts && (
          <Link to="/pro/demo" onClick={() => track(EVENT[placement], { action: 'demo' })} className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-cyan-300 hover:text-cyan-200">
            See the demo
          </Link>
        )}
        <Link to="/pro" onClick={() => track(EVENT[placement], { action: 'pro' })} className="rounded-md bg-gradient-to-br from-cyan-400 to-cyan-500 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-slate-900 shadow-sm shadow-cyan-500/40 transition-all hover:brightness-110">
          {alerts ? 'Get the alerts →' : 'See Pro →'}
        </Link>
      </div>
    </aside>
  );
}
