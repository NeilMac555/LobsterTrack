import type { MatchSummary, MatchDetail, LeagueSummary, Stats, BiggestMover, MatchTotals, SyndicateMove, MatchSpreads, SteamResultsData, ClosingLinesResponse, MatchClosingLinesResponse, XGDataResponse, XgUndershootingResponse, XgTableResponse, XgTableRow, JusticeResponse, TeamPLResponse, InPlayJumpsResponse, LateSteamResponse, LeagueConstantsResponse, ForecastRegistry, ForecastResponse, RecentForecastsResponse, PowerRatingsResponse, PowerRatingHistoryResponse, FavDogData, FavDogTeamData, FavDogTeamsData, LeagueFixtures, RelatedMatches, MatchSummaryData } from '../types';

const API_BASE = '/api';

export async function getPredictorBaselines(): Promise<import('../types').PredictorBaselinesResponse> {
  return fetchJson<import('../types').PredictorBaselinesResponse>(`${API_BASE}/predictor-baselines`);
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  return response.json();
}

export async function getLeagues(): Promise<LeagueSummary[]> {
  return fetchJson<LeagueSummary[]>(`${API_BASE}/leagues`);
}

export async function getLeagueConstants(): Promise<LeagueConstantsResponse> {
  return fetchJson<LeagueConstantsResponse>(`${API_BASE}/league-constants`);
}

export async function getPowerRankings(): Promise<PowerRatingsResponse> {
  return fetchJson<PowerRatingsResponse>(`${API_BASE}/power-rankings`);
}

export async function getPowerRankingHistory(team: string): Promise<PowerRatingHistoryResponse> {
  return fetchJson<PowerRatingHistoryResponse>(`${API_BASE}/power-rankings/${encodeURIComponent(team)}/history`);
}

export async function getMatches(params?: {
  league?: string;
  upcoming_only?: boolean;
  limit?: number;
}): Promise<MatchSummary[]> {
  const searchParams = new URLSearchParams();
  if (params?.league) searchParams.set('league', params.league);
  if (params?.upcoming_only !== undefined) searchParams.set('upcoming_only', String(params.upcoming_only));
  if (params?.limit) searchParams.set('limit', String(params.limit));

  const query = searchParams.toString();
  return fetchJson<MatchSummary[]>(`${API_BASE}/matches${query ? `?${query}` : ''}`);
}

export async function getMatchDetail(matchId: string): Promise<MatchDetail> {
  return fetchJson<MatchDetail>(`${API_BASE}/matches/${matchId}`);
}

export async function getTeamMarketContext(matchId: string, signal?: AbortSignal): Promise<import('../types').TeamMarketContextData> {
  return fetchJson<import('../types').TeamMarketContextData>(`${API_BASE}/matches/${encodeURIComponent(matchId)}/market-context`, { signal });
}

export async function getStats(): Promise<Stats> {
  return fetchJson<Stats>(`${API_BASE}/stats`);
}

export async function triggerFetch(): Promise<{ matches_found: number; odds_stored: number }> {
  const response = await fetch(`${API_BASE}/fetch`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  return response.json();
}

export async function getBiggestMovers(
  limit: number = 4,
  sportKey?: string,
): Promise<BiggestMover[]> {
  const sp = new URLSearchParams();
  sp.set('limit', String(limit));
  if (sportKey) sp.set('sport_key', sportKey);
  return fetchJson<BiggestMover[]>(`${API_BASE}/biggest-movers?${sp.toString()}`);
}

export async function getMatchTotals(matchId: string): Promise<MatchTotals> {
  return fetchJson<MatchTotals>(`${API_BASE}/matches/${matchId}/totals`);
}

// The delivered Telegram alert record: season totals plus the most
// recent settled alerts. Settled only, so it never shows a live alert.
export async function getTelegramResults(limit: number = 10): Promise<SteamResultsData> {
  return fetchJson<SteamResultsData>(`${API_BASE}/telegram-results?limit=${limit}`, { cache: 'no-store' });
}

export async function getSyndicateMoves(limit: number = 4): Promise<SyndicateMove[]> {
  return fetchJson<SyndicateMove[]>(`${API_BASE}/syndicate-moves?limit=${limit}`);
}

export async function getMatchSpreads(matchId: string): Promise<MatchSpreads> {
  return fetchJson<MatchSpreads>(`${API_BASE}/matches/${matchId}/spreads`);
}

export async function getFavDogResults(params?: {
  league?: string;
  seasons?: string;
  venue?: string;
}): Promise<FavDogData> {
  const searchParams = new URLSearchParams();
  if (params?.league) searchParams.set('league', params.league);
  if (params?.seasons) searchParams.set('seasons', params.seasons);
  if (params?.venue) searchParams.set('venue', params.venue);
  const query = searchParams.toString();
  return fetchJson<FavDogData>(`${API_BASE}/fav-dog-results${query ? `?${query}` : ''}`);
}

export async function getFavDogTeams(league = 'soccer_epl'): Promise<FavDogTeamsData> {
  return fetchJson<FavDogTeamsData>(`${API_BASE}/fav-dog-results/teams?league=${encodeURIComponent(league)}`);
}

export async function getFavDogTeam(params: {
  team: string;
  league?: string;
  seasons?: string;
  venue?: string;
}): Promise<FavDogTeamData> {
  const searchParams = new URLSearchParams();
  searchParams.set('team', params.team);
  if (params.league) searchParams.set('league', params.league);
  if (params.seasons) searchParams.set('seasons', params.seasons);
  if (params.venue) searchParams.set('venue', params.venue);
  return fetchJson<FavDogTeamData>(`${API_BASE}/fav-dog-results/team?${searchParams.toString()}`);
}

export async function getSteamResults(params?: {
  league?: string;
  limit?: number;
  days?: number;
}): Promise<SteamResultsData> {
  const searchParams = new URLSearchParams();
  if (params?.league) searchParams.set('league', params.league);
  if (params?.limit) searchParams.set('limit', String(params.limit));
  if (params?.days) searchParams.set('days', String(params.days));

  const query = searchParams.toString();
  // Steam Results is the delivered Pro Telegram alert record.
  return fetchJson<SteamResultsData>(`${API_BASE}/telegram-results${query ? `?${query}` : ''}`, { cache: 'no-store' });
}

export async function getDrifterResults(params?: {
  league?: string;
  limit?: number;
  days?: number;
}): Promise<SteamResultsData> {
  // Same response shape as steam results — just inverted source data.
  const searchParams = new URLSearchParams();
  if (params?.league) searchParams.set('league', params.league);
  if (params?.limit) searchParams.set('limit', String(params.limit));
  if (params?.days) searchParams.set('days', String(params.days));

  const query = searchParams.toString();
  return fetchJson<SteamResultsData>(`${API_BASE}/drifter-results${query ? `?${query}` : ''}`, { cache: 'no-store' });
}

export async function getClosingLines(params?: {
  league?: string;
  market_type?: string;
  team?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
}): Promise<ClosingLinesResponse> {
  const searchParams = new URLSearchParams();
  if (params?.league) searchParams.set('league', params.league);
  if (params?.market_type) searchParams.set('market_type', params.market_type);
  if (params?.team) searchParams.set('team', params.team);
  if (params?.date_from) searchParams.set('date_from', params.date_from);
  if (params?.date_to) searchParams.set('date_to', params.date_to);
  if (params?.limit) searchParams.set('limit', String(params.limit));
  const query = searchParams.toString();
  return fetchJson<ClosingLinesResponse>(`${API_BASE}/closing-lines${query ? `?${query}` : ''}`);
}

export async function getClosingLinesGrouped(params?: {
  offset?: number;
  league?: string;
  limit?: number;
}): Promise<MatchClosingLinesResponse> {
  const searchParams = new URLSearchParams();
  if (params?.offset) searchParams.set("offset", String(params.offset));
  if (params?.league) searchParams.set('league', params.league);
  if (params?.limit) searchParams.set('limit', String(params.limit));
  const query = searchParams.toString();
  return fetchJson<MatchClosingLinesResponse>(`${API_BASE}/closing-lines/grouped${query ? `?${query}` : ''}`);
}

export async function getXGTeams(league: string): Promise<{ teams: string[] }> {
  return fetchJson<{ teams: string[] }>(`${API_BASE}/rolling-xg/teams?league=${encodeURIComponent(league)}`);
}

export async function getJusticeTable(months: 6 | 12 = 12): Promise<JusticeResponse> {
  return fetchJson<JusticeResponse>(`${API_BASE}/xg-goals/justice?months=${months}`);
}

export async function getXgTable(months: 6 | 12 = 12): Promise<XgTableResponse> {
  return fetchJson<XgTableResponse>(`${API_BASE}/xg-goals/table?months=${months}`);
}

export async function getXgClub(league: string, team: string, months: 6 | 12 = 12): Promise<{ row: XgTableRow | null }> {
  return fetchJson<{ row: XgTableRow | null }>(`${API_BASE}/xg-goals/club?league=${encodeURIComponent(league)}&team=${encodeURIComponent(team)}&months=${months}`);
}

export async function getXgUndershooting(months: 6 | 12 = 12, limit = 10): Promise<XgUndershootingResponse> {
  return fetchJson<XgUndershootingResponse>(`${API_BASE}/xg-goals/undershooting?months=${months}&limit=${limit}`);
}

export async function getXGData(league: string, team: string): Promise<XGDataResponse> {
  const params = new URLSearchParams({ league, team });
  return fetchJson<XGDataResponse>(`${API_BASE}/rolling-xg?${params}`);
}

export async function getInPlayJumps(params?: {
  league?: string;
  days?: number;
  inplay_anchor_min?: number;
  max_anchor_min?: number;
  min_delta_pp?: number;
  include_early_goals?: boolean;
  limit?: number;
}): Promise<InPlayJumpsResponse> {
  const sp = new URLSearchParams();
  if (params?.league) sp.set('league', params.league);
  if (params?.days !== undefined) sp.set('days', String(params.days));
  if (params?.inplay_anchor_min !== undefined) sp.set('inplay_anchor_min', String(params.inplay_anchor_min));
  if (params?.max_anchor_min !== undefined) sp.set('max_anchor_min', String(params.max_anchor_min));
  if (params?.min_delta_pp !== undefined) sp.set('min_delta_pp', String(params.min_delta_pp));
  if (params?.include_early_goals) sp.set('include_early_goals', 'true');
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  const q = sp.toString();
  return fetchJson<InPlayJumpsResponse>(`${API_BASE}/in-play-jumps${q ? `?${q}` : ''}`);
}

export async function getLateSteam(params?: {
  league?: string;
  days?: number;
  window_minutes?: number;
  min_delta_pp?: number;
  upcoming?: boolean;
  limit?: number;
}): Promise<LateSteamResponse> {
  const sp = new URLSearchParams();
  if (params?.league) sp.set('league', params.league);
  if (params?.days !== undefined) sp.set('days', String(params.days));
  if (params?.window_minutes !== undefined) sp.set('window_minutes', String(params.window_minutes));
  if (params?.min_delta_pp !== undefined) sp.set('min_delta_pp', String(params.min_delta_pp));
  if (params?.upcoming) sp.set('upcoming', 'true');
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  const q = sp.toString();
  return fetchJson<LateSteamResponse>(`${API_BASE}/late-steam${q ? `?${q}` : ''}`);
}

export async function getTeamPnL(params?: {
  league?: string;
  seasons?: string;       // comma-separated season codes, e.g. '2425,2526'
  stake?: number;
  date_from?: string;
  opponents?: string;     // 'top' to restrict to matches vs the league's hardcoded top sides
}): Promise<TeamPLResponse> {
  const searchParams = new URLSearchParams();
  if (params?.league) searchParams.set('league', params.league);
  if (params?.seasons) searchParams.set('seasons', params.seasons);
  if (params?.stake) searchParams.set('stake', String(params.stake));
  if (params?.opponents) searchParams.set('opponents', params.opponents);
  if (params?.date_from) searchParams.set('date_from', params.date_from);
  const query = searchParams.toString();
  return fetchJson<TeamPLResponse>(`${API_BASE}/team-pnl${query ? `?${query}` : ''}`);
}

// ===== Forecast Engine =====

export async function getForecastRegistry(): Promise<ForecastRegistry> {
  return fetchJson<ForecastRegistry>(`${API_BASE}/forecast/registry`);
}

export async function createForecast(question: string): Promise<ForecastResponse> {
  const response = await fetch(`${API_BASE}/forecast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  return response.json();
}

export async function getRecentForecasts(limit: number = 6): Promise<RecentForecastsResponse> {
  return fetchJson<RecentForecastsResponse>(`${API_BASE}/forecast/recent?limit=${limit}`);
}

export async function getLeagueFixtures(slug: string): Promise<LeagueFixtures> {
  return fetchJson<LeagueFixtures>(`${API_BASE}/fixtures/league/${encodeURIComponent(slug)}`);
}

export async function getRelatedMatches(matchId: string): Promise<RelatedMatches> {
  return fetchJson<RelatedMatches>(`${API_BASE}/fixtures/related/${encodeURIComponent(matchId)}`);
}

export async function getMatchSummary(matchId: string): Promise<MatchSummaryData> {
  return fetchJson<MatchSummaryData>(`${API_BASE}/fixtures/summary/${encodeURIComponent(matchId)}`);
}
