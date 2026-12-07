import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { BiggestMover, SteamResultsData } from '../types';
import { formatKickoff, type TimeMode } from '../utils/time';
import { formatOdds, type OddsFormat } from '../utils/odds';
import Sparkline from './Sparkline';
import TeamBadge from './TeamBadge';
import './HomeHero.css';

type LoadState = 'loading' | 'ready' | 'error';

interface HomeHeroProps {
  record: SteamResultsData | null;
  recordState: LoadState;
  mover: BiggestMover | null;
  moversState: LoadState;
  isSubscribed: boolean;
  joinTelegram: () => Promise<void>;
  timeMode: TimeMode;
  oddsFormat: OddsFormat;
}

function Arrow() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}

function signed(value: number | null | undefined, digits: number, suffix: string) {
  return value == null ? '—' : `${value >= 0 ? '+' : ''}${value.toFixed(digits)}${suffix}`;
}

function returnTone(value: number | null | undefined) {
  return value == null || value === 0 ? '' : value > 0 ? 'home-hero-positive' : 'home-hero-negative';
}

export default function HomeHero({ record, recordState, mover, moversState, isSubscribed, joinTelegram, timeMode, oddsFormat }: HomeHeroProps) {
  const [joining, setJoining] = useState(false);
  const hasRecord = record != null && record.total_moves > 0;
  const profit = hasRecord ? record.profit_units : null;
  const roi = hasRecord ? record.roi_percent : null;
  const shortening = mover?.direction === 'down';
  const teamSelection = mover?.outcome === 'home' || mover?.outcome === 'away';
  const hasChart = !!mover?.sparkline && mover.sparkline.length > 1;

  async function connectTelegram() {
    setJoining(true);
    try {
      await joinTelegram();
    } finally {
      setJoining(false);
    }
  }

  return <section className="home-hero" aria-labelledby="home-hero-title">
    <div className="home-hero-copy">
      <h1 id="home-hero-title">Follow Pinnacle moves.<br />Get alerts on Telegram.</h1>
      <p className="home-hero-description">Selected football price moves from our custom-built alert system, delivered to SteamWatch Pro members.</p>

      <dl className="home-hero-stats" aria-label="Telegram alert record">
        <div><dt>Profit</dt><dd className={returnTone(profit)}>{signed(profit, 2, 'u')}</dd></div>
        <div><dt>ROI</dt><dd className={returnTone(roi)}>{signed(roi, 1, '%')}</dd></div>
        <div><dt>Settled alerts</dt><dd>{record == null ? '—' : record.total_moves.toLocaleString()}</dd></div>
      </dl>
      <p className="home-hero-record-note" role="status">
        {hasRecord ? 'Since 1 Sep 2026 · Recorded stakes and alert prices, before commission'
          : recordState === 'loading' ? 'Loading the published alert record…'
            : recordState === 'error' ? 'The alert record is temporarily unavailable.' : 'No settled alerts to display yet.'}
      </p>

      <div className="home-hero-actions">
        {isSubscribed
          ? <button type="button" className="home-hero-primary" onClick={connectTelegram} disabled={joining} aria-busy={joining}>{joining ? 'Connecting…' : 'Get Pro alerts'}<Arrow /></button>
          : <Link to="/pro" className="home-hero-primary">Get Pro alerts<Arrow /></Link>}
        <a href="#alert-record" className="home-hero-secondary">View results<Arrow /></a>
      </div>
      {!isSubscribed && <p className="home-hero-offer">€19.99/month or €149/year. <strong>STEAM50</strong> gives 50% off for life.</p>}
      <p className="home-hero-cadence">Built by SteamWatch. Our proprietary filters select the moves; Telegram brings them to you.</p>
      <p className="home-hero-disclaimer">Past results do not guarantee future returns.</p>
    </div>

    <article className="home-hero-move" aria-labelledby="home-hero-move-title">
      <div className="home-hero-move-heading">
        <h2 id="home-hero-move-title">Top move now</h2>
        {moversState === 'ready' && mover && <span>{mover.league_name}</span>}
      </div>
      {moversState !== 'ready'
        ? <p className="home-hero-move-status" role="status">{moversState === 'loading' ? 'Loading market moves…' : 'Market moves are temporarily unavailable.'}</p>
        : mover ? <Link to={`/match/${mover.match_id}`} className="home-hero-move-link" aria-label={`View ${mover.home_team} vs ${mover.away_team} odds movement`}>
          <div className="home-hero-fixture">
            <div className="home-hero-badges">
              {teamSelection
                ? <TeamBadge team={mover.outcome_name} badgeUrl={mover.outcome === 'home' ? mover.home_badge_url : mover.away_badge_url} size="lg" />
                : <><TeamBadge team={mover.home_team} badgeUrl={mover.home_badge_url} size="md" /><TeamBadge team={mover.away_team} badgeUrl={mover.away_badge_url} size="md" /></>}
            </div>
            <div>
              <h3>{teamSelection ? mover.outcome_name : `${mover.home_team} vs ${mover.away_team}`}</h3>
              <p>{teamSelection ? `${mover.home_team} vs ${mover.away_team}` : mover.outcome_name}</p>
              <p className="home-hero-kickoff">{formatKickoff(mover.commence_time, 'EEE d MMM, HH:mm', timeMode)}{timeMode === 'utc' ? ' UTC' : ''}</p>
            </div>
          </div>

          <div className="home-hero-prices">
            <div className="home-hero-odds-pair">
              <div><span>Earlier</span><strong>{formatOdds(mover.opening_odds, oddsFormat)}</strong></div>
              <span className="home-hero-price-arrow" aria-hidden="true">→</span>
              <div><span>Latest</span><strong className={shortening ? 'home-hero-negative' : 'home-hero-positive'}>{formatOdds(mover.current_odds, oddsFormat)}</strong></div>
            </div>
            <p className={`home-hero-movement ${shortening ? 'home-hero-negative' : 'home-hero-positive'}`}>{shortening ? 'Shortened' : 'Drifted'}<strong>{Math.abs(mover.movement_percent).toFixed(1)}%</strong></p>
          </div>

          {hasChart ? <div className="home-hero-chart"><Sparkline values={mover.sparkline} width={480} height={80} color={shortening ? '#f87171' : '#34d399'} /></div>
            : <p className="home-hero-chart-empty">Price history is building.</p>}
          <div className="home-hero-move-footer"><span>Recorded odds · last 48 hours</span><span className="home-hero-view-match">View match<Arrow /></span></div>
        </Link> : <p className="home-hero-move-status" role="status">No upcoming moves to show yet.</p>}
    </article>
  </section>;
}
