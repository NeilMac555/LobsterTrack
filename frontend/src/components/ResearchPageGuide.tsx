// Rendered both into the initial HTML and into the interactive page.
const link = 'text-cyan-300 underline underline-offset-4 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300 focus-visible:outline-offset-4';
const details = 'border-t border-slate-700/60 py-3';
const summary = 'cursor-pointer font-semibold text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-300';

export function ClosingLinesGuide() {
  return <section aria-label="About the closing odds archive" className="max-w-[72ch] text-sm leading-relaxed text-slate-300 mb-6">
    <p className="mb-4">Compare Pinnacle opening and closing odds for football: 1X2, Asian handicaps and goal totals. Choose a league and matchweek, then open a match for its full price history.</p>
    <details className={details}>
      <summary className={summary}>What counts as the closing price?</summary>
      <p className="mt-2">The close is SteamWatch’s last recorded Pinnacle quote before the scheduled kickoff, sourced through The Odds API. It is a captured snapshot, not a guarantee of the final tradable tick. Missing markets stay blank; a missing Pinnacle close is not replaced with another bookmaker.</p>
    </details>
    <details className={details}>
      <summary className={summary}>How do I compare my bet with the close?</summary>
      <p className="mt-2">Compare the same selection and line. Taking 2.20 when the same selection closes at 2.00 gives a 10% price advantage: (2.20 / 2.00 − 1) × 100. That is raw-price CLV, not realised profit or a margin-free estimate of value. An Over 2.5 bet cannot be compared directly with an Over 3.0 price.</p>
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
