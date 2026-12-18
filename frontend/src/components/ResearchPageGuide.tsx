import { ClvCalculator } from './ClvCalculator';

// Rendered both into the initial HTML and into the interactive page.
const link = 'text-cyan-300 underline underline-offset-4 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300 focus-visible:outline-offset-4';
const details = 'border-t border-slate-700/60 py-3';
const summary = 'cursor-pointer font-semibold text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-300';

export function ClosingLinesGuide() {
  return <section aria-label="About the closing odds archive" className="max-w-5xl text-sm leading-relaxed text-slate-300 mb-6">
    <p className="mb-4">Compare Pinnacle opening and closing odds for football: 1X2, Asian handicaps and goal totals. Choose a league and matchweek, then open a match for its full price history.</p>
    <ClvCalculator />
    <details className={details}>
      <summary className={summary}>What counts as the closing price?</summary>
      <p className="mt-2">The close is SteamWatch’s last recorded Pinnacle quote before the scheduled kickoff, sourced through The Odds API. It is a captured snapshot, not a guarantee of the final tradable tick. Missing markets stay blank; a missing Pinnacle close is not replaced with another bookmaker.</p>
    </details>
    <details className={details}>
      <summary className={summary}>Did you beat the close? Worked CLV examples</summary>
      <p className="mt-3">For the same selection and line, raw closing line value (CLV) = (decimal odds taken ÷ closing odds − 1) × 100. Positive means you got a bigger price. Use decimal odds even if you normally display US odds.</p>
      <p className="mt-3"><a className={link} href="/match/e13b3fcbc90c658c72551d15ac24dbff">Lazio v Roma, 13 December 2026</a> · Lazio closed at 3.38. The bets below are illustrative.</p>
      <ul className="my-3 space-y-2 font-mono">
        <li><strong className="text-emerald-400">+6.51%</strong> · Took 3.60 → (3.60 ÷ 3.38 − 1) × 100</li>
        <li><strong className="text-red-400">−5.33%</strong> · Took 3.20 → (3.20 ÷ 3.38 − 1) × 100</li>
      </ul>
      <p>Lazio won, so both bets paid out. Only the first beat the close. This comparison includes bookmaker margin and cannot tell you your expected profit.</p>
      <p className="mt-3"><strong>Asian handicap.</strong> Lazio +0.25 closed at 1.99. Taking 2.05 on the same handicap gives +3.02% raw CLV. A price for Lazio +0.5 settles differently.</p>
      <p className="mt-3"><strong>Goal totals.</strong> Over 3.0 closed at 1.96. If you took Over 2.5, look for the closing price for Over 2.5. With exactly three goals your bet wins and Over 3.0 pushes. If the matching price is missing, leave CLV blank.</p>
      <p className="mt-3">Browse <a className={link} href="/closing-lines?league=soccer_italy_serie_a">Serie A</a> · <a className={link} href="/closing-lines?league=soccer_epl">Premier League</a> · <a className={link} href="/closing-lines?league=soccer_uefa_champs_league">Champions League</a></p>
      <p className="mt-2"><a className={link} href="/blog/what-is-closing-line-value-in-football-betting">Understand closing line value</a> · <a className={link} href="/dropping-odds">See today’s dropping odds</a></p>
    </details>
  </section>;
}

export function PredictorGuide() {
  return <section aria-label="How the Dixon-Coles calculator works" className="max-w-[72ch] text-sm leading-relaxed text-slate-300 mb-6">
    <p className="mb-4">Turn a 20-match sample into football probabilities and fair odds for 1X2, both teams to score, totals and Asian handicaps. Start with the worked example below, or <a className={link} href="#model-inputs">go to the calculator</a>.</p>
    <details className={details}>
      <summary className={summary}>What is the Dixon-Coles model?</summary>
      <p className="mt-2">It adjusts a Poisson score model for the dependence between low scores, particularly 0–0, 1–0, 0–1 and 1–1. SteamWatch estimates each team’s goal rate from your inputs, applies a Dixon-Coles correction and adds the score probabilities to price each market.</p>
    </details>
    <details className={details}>
      <summary className={summary}>What does this calculator estimate?</summary>
      <p className="mt-2">This is an xG-based pricing baseline with league, home-advantage and optional form and absence adjustments. It does not fit the original paper’s team ratings and parameters to a results database. Your sample, assumptions and team news affect the output; fair odds contain no bookmaker margin and are not a guarantee of an edge.</p>
      <p className="mt-2">Use the same provider and last 20 completed league matches for both teams, with home and away games combined. <a className={link} href="/tools/form-lab">Find team form data</a>, then <a className={link} href="/closing-lines">compare with Pinnacle’s closing prices</a>.</p>
    </details>
  </section>;
}
