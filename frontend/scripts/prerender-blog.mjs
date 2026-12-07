/**
 * Post-build script: generates static HTML for each blog post so that
 * crawlers (which don't run JS) receive full article content, meta tags,
 * and JSON-LD schema markup.
 *
 * Run after `vite build`:
 *   node scripts/prerender-blog.mjs
 *
 * Output: dist/blog/<slug>/index.html for every post listed below.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, '..', 'dist');
const DOMAIN = 'https://www.steamwatch.io';
const OWNERSHIP = JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'content', 'ownership.json'), 'utf-8'));
const PRO = JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'content', 'pro.json'), 'utf-8'));

// ---------------------------------------------------------------------------
// Blog post metadata — keep in sync with src/blog/posts.tsx
// When adding a new post: add an entry here AND in posts.tsx
// ---------------------------------------------------------------------------
const POSTS = [
  {
    slug: 'what-are-steam-moves-in-football-betting',
    title: 'What Are Steam Moves in Football Betting?',
    description:
      'Steam moves explained: what they are, how to spot them, why they matter for football bettors, and how to use sharp money signals in your betting process.',
    author: 'Neil Macdonald',
    datePublished: '2026-03-16',
    faq: [
      {
        question: 'What is a steam move in football betting?',
        answer:
          'A steam move is a sudden, significant shift in a betting line caused by sharp money — from syndicates, professional bettors, and algorithms — hitting the market. When one sportsbook adjusts its line, others follow, creating a cascade effect known as steam.',
      },
      {
        question: 'How do you spot a steam move?',
        answer:
          'Look for reverse line movement (line moves opposite to public money), synchronised movement across multiple sportsbooks with no news trigger, and rapid line changes within minutes. Tracking tools that monitor Pinnacle odds in real-time are the most reliable way to identify steam.',
      },
      {
        question: 'What is the difference between steam moves and regular line movement?',
        answer:
          'Regular line movement can be caused by team news, public money, or liability management. Steam moves are specifically driven by sharp, informed money — bettors with an analytical or informational edge — and typically cascade across multiple books quickly.',
      },
      {
        question: 'Why is Pinnacle important for tracking steam moves?',
        answer:
          'Pinnacle takes the highest limits in the world and their lines are shaped by the sharpest bettors. When Pinnacle moves a line, the rest of the market follows. It is the benchmark for identifying genuine sharp action.',
      },
    ],
    noscriptHtml: `<h1>What Are Steam Moves in Football Betting?</h1>
<p>By Neil Macdonald — March 16, 2026</p>
<p>A steam move is a sudden, significant shift in a betting line caused by sharp money hitting the market. Not square money. Not public money. Sharp money — from syndicates, professional bettors, and algorithms that have identified an edge.</p>
<p>When a sharp bettor or group places a large wager at one sportsbook, that book adjusts its line. Other books see the move and adjust too, even if they haven't taken the same action. This cascade effect — one book moves, then another, then another — is the "steam."</p>
<p>It happens fast. Sometimes within minutes. If you blink, you miss it.</p>
<h2>Steam Moves vs Line Movement</h2>
<p>Not all line movement is steam. Lines move for plenty of reasons: team news, public money, or liability management. A steam move is different. It's driven by information or analysis the market hasn't priced in yet. The money is smart, the move is sharp, and it usually sticks.</p>
<h2>Why Steam Moves Matter</h2>
<p>The betting market is an information market. Oddsmakers set lines, and then the market corrects them. Steam moves are the market saying "this number is wrong" with real money behind it.</p>
<p>For football bettors, steam moves matter because they reveal where the edge is, they tell you who's betting (not just what), and the value disappears fast.</p>
<h2>How to Spot a Steam Move</h2>
<p>Watch for reverse line movement, track line movement across books, use odds tracking tools, and remember that speed matters — steam moves happen in minutes, not hours.</p>
<h2>Steam Moves in Football Markets</h2>
<p>Asian handicap markets are where the sharpest money lives. Total goals markets are another favourite for sharp action. Match result (1X2) markets are noisy with public money. Confirmed lineups 60-90 minutes before kick-off create a predictable window of sharp activity.</p>
<h2>How to Use Steam Moves</h2>
<p>Follow early, don't chase dead steam. Context matters — understand why the money is moving. Pinnacle is your benchmark. Build steam moves into your process as confirmation, not your entire edge.</p>
<h2>Frequently Asked Questions</h2>
<h3>What is a steam move in football betting?</h3>
<p>A steam move is a sudden, significant shift in a betting line caused by sharp money — from syndicates, professional bettors, and algorithms — hitting the market. When one sportsbook adjusts its line, others follow, creating a cascade effect known as steam.</p>
<h3>How do you spot a steam move?</h3>
<p>Look for reverse line movement (line moves opposite to public money), synchronised movement across multiple sportsbooks with no news trigger, and rapid line changes within minutes. Tracking tools that monitor Pinnacle odds in real-time are the most reliable way to identify steam.</p>
<h3>What is the difference between steam moves and regular line movement?</h3>
<p>Regular line movement can be caused by team news, public money, or liability management. Steam moves are specifically driven by sharp, informed money and typically cascade across multiple books quickly.</p>
<h3>Why is Pinnacle important for tracking steam moves?</h3>
<p>Pinnacle takes the highest limits in the world and their lines are shaped by the sharpest bettors. <a href="https://www.steamwatch.io/dropping-odds">When Pinnacle moves</a> a line, the rest of the market follows. It is the benchmark for identifying genuine sharp action.</p>
<p><a href="https://www.steamwatch.io/steam-results">View Steam Results on SteamWatch</a></p>`,
  },
  {
    slug: 'what-is-closing-line-value-in-football-betting',
    title: 'What Is Closing Line Value (CLV) in Football Betting?',
    seoTitle: 'Closing Line Value (CLV) in Football Betting | SteamWatch',
    description:
      'What closing line value is, how to calculate it in implied probability, why beating the close predicts long-term profit, and how to track it.',
    author: 'Neil Macdonald',
    datePublished: '2026-08-15',
    faq: [
      {
        question: 'What is closing line value in betting?',
        answer:
          'Closing line value (CLV) is the difference between the odds you took and the final odds available just before kickoff — the closing line. If you backed a team at 2.20 and it closed at 2.00, you beat the close and hold positive CLV on that bet.',
      },
      {
        question: 'Why does the closing line matter so much?',
        answer:
          'The closing line is the most informed price the market ever produces — it has absorbed every bet, every team-news drop and every model that fired before kickoff. Beating it consistently means you are getting better prices than the market’s final judgement, which is the strongest known predictor of long-term profit.',
      },
      {
        question: 'How do you calculate CLV?',
        answer:
          'Convert both prices to implied probability (1 divided by decimal odds) and take the difference. Backing at 2.20 is a 45.5% implied price; a 2.00 close is 50%. You beat the close by 4.5 percentage points. Measuring in probability, not raw odds, keeps favourites and longshots comparable.',
      },
      {
        question: 'Is beating the closing line proof you are a winning bettor?',
        answer:
          'Over a meaningful sample, yes — it is the best evidence available, and it shows up long before profit does. Results in small samples are mostly luck; CLV is not. A bettor who beats the close consistently is expected to win long-term even through losing runs, and a profitable bettor with consistently negative CLV is expected to give it back.',
      },
    ],
    noscriptHtml: `<h1>What Is Closing Line Value (CLV) in Football Betting?</h1>
<p>By Neil Macdonald — August 15, 2026</p>
<p>Closing line value (CLV) is the difference between the odds you took and the final odds available just before kickoff — <a href="https://www.steamwatch.io/blog/how-to-read-closing-lines-in-football-betting">the closing line</a>. Back a team at 2.20 that closes at 2.00 and you beat the close. Do that consistently and you are almost certainly a long-term winner, whatever this month's results say.</p>
<h2>Why the closing line is the benchmark</h2>
<p>The closing line is the most informed price the market ever produces. By kickoff it has absorbed every bet, every confirmed team-news drop, and every model that fired. At a high-limit book like Pinnacle, the close is the sharpest single estimate of the true probabilities that exists anywhere.</p>
<h2>How to calculate CLV</h2>
<p>Convert both prices to implied probability (1 / decimal odds) and take the difference. 2.20 is 45.5%; a 2.00 close is 50%. You beat the close by 4.5 percentage points. Measure in probability, not raw odds, so favourites and longshots stay comparable.</p>
<h2>Why CLV predicts profit</h2>
<p>Short-term results are mostly luck. CLV is not. If your bets consistently beat the closing price, you are systematically buying probability for less than the market's final estimate of what it is worth — and over a large sample that edge must show up as profit. The reverse also holds: a hot streak with negative CLV is borrowed money.</p>
<h2>How to track it</h2>
<p>Record the price you took and compare it to the close for every bet. SteamWatch records opening and closing Pinnacle prices for every tracked match across 1X2, Asian Handicap and Totals markets.</p>
<p><a href="https://www.steamwatch.io/closing-lines">View Closing Lines on SteamWatch</a></p>`,
  },
  {
    slug: 'what-is-a-drifter-in-football-betting',
    title: 'What Is a Drifter in Football Betting?',
    description:
      'What it means when football odds drift, why prices lengthen before kickoff, how drift relates to steam, and what the data says about backing drifters.',
    author: 'Neil Macdonald',
    datePublished: '2026-08-15',
    faq: [
      {
        question: 'What is a drifter in football betting?',
        answer:
          'A drifter is a selection whose odds lengthen before kickoff — the price "drifts" out, meaning its implied probability falls. A team that opens at 2.00 and closes at 2.30 has drifted: the market’s final estimate of its chances dropped from 50% to about 43.5%.',
      },
      {
        question: 'Why do football odds drift?',
        answer:
          'A price drifts when the weight of money and information moves against that outcome — the market is backing the other side, team news has weakened the case, or the opening price was simply set too short. Whatever the cause, drift means the market has revised that outcome’s probability downward.',
      },
      {
        question: 'Is backing drifters profitable?',
        answer:
          'Blindly backing every drifter means systematically taking outcomes the market has downgraded — the closing price is the market’s most informed estimate, and drift means that estimate fell. Any strategy involving drifters needs a real reason to believe the drift overshot, and a tracked record to prove it. Judge it with data, not instinct.',
      },
      {
        question: 'What is the opposite of a drifter?',
        answer:
          'A steamer — a selection whose odds shorten before kickoff as money arrives on it. Steam and drift are two views of the same repricing: when one outcome in a market steams, the probability has to come from somewhere, and the other outcomes drift.',
      },
    ],
    noscriptHtml: `<h1>What Is a Drifter in Football Betting?</h1>
<p>By Neil Macdonald — August 15, 2026</p>
<p>A drifter is a selection whose odds lengthen before kickoff — the price "drifts" out, meaning its implied probability falls. A team that opens at 2.00 and closes at 2.30 has drifted: the market's final estimate of its chances dropped from 50% to roughly 43.5%.</p>
<h2>Drift is the other half of steam</h2>
<p>Probability in a market has to add up. When money piles onto one outcome and its price shortens (<a href="https://www.steamwatch.io/blog/what-are-steam-moves-in-football-betting">steam</a>), that probability comes from somewhere — the other outcomes lengthen. Steam and drift are two views of the same repricing. SteamWatch tracks both sides: steam moves on one page, drifters on another, each with the outcome recorded afterwards.</p>
<h2>Why odds drift</h2>
<p>A price drifts when the weight of money and information moves against that outcome: the market is backing the other side, confirmed team news weakened the case, or the opening price was simply too short. Whatever the specific cause, drift means the market revised that outcome's probability downward — and kept revising it until kickoff.</p>
<h2>Backing or fading drifters</h2>
<p>Blindly backing drifters means systematically taking outcomes the market downgraded. Blindly fading them means laying prices the market has already corrected. Neither is free money — which is why the honest approach is to track what actually happened, match after match, and let the record speak.</p>
<p><a href="https://www.steamwatch.io/drifters">View Drifters on SteamWatch</a></p>`,
  },
  {
    slug: 'how-to-read-closing-lines-in-football-betting',
    title: 'How to Read Closing Lines in Football Betting',
    description:
      'How to read closing lines: convert odds to implied probability, compare opening and closing prices, and know which markets to trust.',
    author: 'Neil Macdonald',
    datePublished: '2026-08-15',
    faq: [
      {
        question: 'What is a closing line?',
        answer:
          'The closing line is the final odds available on a market just before kickoff. It is the market’s last and most informed price — every bet, lineup announcement and piece of news that arrived before the match is reflected in it.',
      },
      {
        question: 'What does it mean when the closing line is different from the opening line?',
        answer:
          'The gap between open and close is the market’s week of learning compressed into one number. A price that shortened from open to close means the market raised that outcome’s probability; a price that lengthened means it lowered it. The bigger the gap, the more the market changed its mind.',
      },
      {
        question: 'How do you convert decimal odds to implied probability?',
        answer:
          'Divide 1 by the decimal odds. Odds of 2.50 imply 1 / 2.50 = 40%. Note that a full market’s implied probabilities sum to slightly more than 100% — the excess is the bookmaker’s margin (vig).',
      },
      {
        question: 'Why use Pinnacle closing lines specifically?',
        answer:
          'Pinnacle takes the highest limits in the world and welcomes winning players, so its prices are shaped by the sharpest money in the market. Its closing line is widely treated as the cleanest available estimate of true match probabilities, which is why analysts benchmark against it.',
      },
    ],
    noscriptHtml: `<h1>How to Read Closing Lines in Football Betting</h1>
<p>By Neil Macdonald — August 15, 2026</p>
<p>The closing line is the final odds available just before kickoff — the market's last and most informed price. Learning to read closes, and the distance between open and close, tells you more about a match's market than any pundit will.</p>
<h2>Convert to implied probability first</h2>
<p>Divide 1 by the decimal odds. 2.50 implies 40%. 1.57 implies 63.7%. A full market sums to slightly over 100% — the excess is the bookmaker's margin. Every serious read of a closing line starts in probability space, not odds space.</p>
<h2>The open-to-close gap is the story</h2>
<p>The difference between the opening and closing price is the market's week of learning compressed into one number. Shortened from 2.20 to 2.00: the market raised that outcome's probability by 4.5 points. Lengthened from 2.00 to 2.30: it cut the estimate by 6.5 points. The bigger the gap, the more the market changed its mind — and the worse the opener was.</p>
<h2>Which market's close to trust</h2>
<p>Asian Handicap closes at high-limit books are the sharpest read on relative team strength — that is where professional volume concentrates. Totals closes are the market's best estimate of goal expectation. 1X2 closes carry more recreational money and slightly more margin, so they are the noisiest of the three.</p>
<h2>What to do with it</h2>
<p>Compare every price you take against the eventual close (<a href="https://www.steamwatch.io/blog/what-is-closing-line-value-in-football-betting">closing line value</a>), and study open-to-close patterns by league and team. SteamWatch records opening and closing Pinnacle prices for every tracked match across all three markets.</p>
<p><a href="https://www.steamwatch.io/closing-lines">View Closing Lines on SteamWatch</a></p>`,
  },
  {
    slug: 'favourite-longshot-bias-in-football-betting',
    title: 'Favourite-Longshot Bias in Football: The Data',
    description:
      'Backing every favourite, underdog and draw at Pinnacle closing prices over 8,867 top-five-league matches since 2021/22. Favourites level, dogs -10.5%.',
    author: 'Neil Macdonald',
    datePublished: '2026-09-02',
    faq: [
      {
        question: 'Are football favourites profitable to bet on?',
        answer:
          'Blindly backing every favourite at Pinnacle closing prices across 8,867 top-five-league matches (2021/22 to August 2026) returned +0.2%, near enough level, so favourites as a group are a break-even bet at the close. Slight favourites (2.19 to 3.09) returned +3.7%, and favourites playing away returned +3.2%.',
      },
      {
        question: 'Why do underdogs lose money in football betting?',
        answer:
          'Underdogs are systematically overpriced by the market, which is the favourite-longshot bias. Blindly backing every underdog at Pinnacle closing prices lost 10.5% across 8,867 matches, and the biggest underdogs (5.30 and above) lost 14.0%. The price has to be wrong by more than that margin before a dog bet is even level.',
      },
      {
        question: 'What is the favourite-longshot bias?',
        answer:
          'The tendency for betting markets to price longshots too short and favourites too long relative to how often each actually wins. In football at Pinnacle closing prices it shows up as favourites returning roughly zero and underdogs returning around minus 10% when backed blindly.',
      },
      {
        question: 'Is backing the draw profitable in football?',
        answer:
          'Blindly backing the draw in every match at Pinnacle closing prices returned -2.0% across 8,867 top-five-league matches, so it sits between favourites and underdogs. The Bundesliga (+1.1%) and Serie A (+0.4%) were the only leagues where the draw came out ahead.',
      },
    ],
    noscriptHtml: `<h1>Favourite-Longshot Bias in Football: The Data</h1>
<p>By Neil Macdonald - September 2, 2026</p>
<p>Every punter has heard that the market overprices longshots. I wanted to see what that looks like in football with real closing prices rather than a paper from 2004, so I ran every <a href="https://www.steamwatch.io/closing-lines">Pinnacle closing 1X2 price</a> we hold across the top 5 leagues, 2021/22 through to the end of August 2026. 8,867 matches. Flat 1 unit on the favourite in every one of them, 1 unit on the dog, 1 unit on the draw, and see what comes back.</p>
<h2>What blind backing returns</h2>
<p>Favourites: +0.2% over 8,867 bets. Near enough level, the vig handed back and nothing else.</p>
<p>Underdogs: -10.5% over the same 8,867 matches.</p>
<p>The draw: -2.0%.</p>
<p>So the dog bettor is paying just over 10p in the pound for the privilege and the fav bettor is paying nothing.</p>
<h2>It gets worse the bigger the dog</h2>
<p>The bands are terciles, 2,956 matches in each, I didn't pick the boundaries. Slight Dog (2.58 to 3.62) -9.6%. Mid Dog (3.62 to 5.30) -8.0%. Super Dog (5.30 to 36.00) -14.0%.</p>
<p>Favourites go the other way. Super Fav (under 1.70) -1.2%, Mid Fav (1.70 to 2.19) -1.8%, Slight Fav (2.19 to 3.09) +3.7%.</p>
<h2>Away favourites are the number to remember</h2>
<p>The market still pays too much respect to home advantage in the 1X2 and it has done for 5 seasons. Fav at home, 5,801 matches, -1.4%. Fav away, 3,066 matches, +3.2%. Slight Favs playing away came in at +6.8%, the dogs at home against them lost 13.3%, and the Super Dogs at home to an away fav lost 18.6p in the pound.</p>
<h2>By league</h2>
<p><a href="https://www.steamwatch.io/league/serie-a">Serie A</a> is the worst place to back a dog, -15.6% overall and -23.9% on Super Dogs, with <a href="https://www.steamwatch.io/league/la-liga">La Liga</a> next at -14.6%.</p>
<p>La Liga favs +3.8%, the only league where all 3 fav bands are positive.</p>
<p><a href="https://www.steamwatch.io/league/bundesliga">Bundesliga</a> favs -1.1% and dogs -6.9%, and it's one of only two leagues where the draw came out ahead (+1.1%), Serie A being the other (+0.4%).</p>
<p><a href="https://www.steamwatch.io/league/ligue-1">Ligue 1</a> Mid Dogs show +8.4%, which I'd treat as noise from 553 matches rather than an edge, the other two dog bands are -5.8% and -16.0%.</p>
<p><a href="https://www.steamwatch.io/league/premier-league">Premier League</a> favs -0.5%, dogs -9.3%, Super Dogs -17.6%.</p>
<h2>What I'd take from it</h2>
<p>Blind favourites come out level and blind dogs cost you just over 10%. You can still back a dog, the price just has to be wrong by more than 10% before you're level, and away favs in tight games are the one blind angle that's been paying.</p>
<p>One patch in the sample: about 200 matches between mid January and mid February 2026, football-data stopped publishing Pinnacle prices in January and our own closing line capture didn't start until the 12th of February. Those use the Betfair Exchange close instead, which is quoted before commission so it runs a shade better than Pinnacle. Everything from the 12th of February on is our own Pinnacle record and it updates every week. Every number above is on the <a href="https://www.steamwatch.io/longshot-bias">Longshot Bias page</a> with league, season and venue filters, and you can pull up any club in the five leagues on its own, Premier League 25/26 and 26/27 are free to look at.</p>
<p><a href="https://www.steamwatch.io/longshot-bias">View Longshot Bias on SteamWatch</a></p>`,
  },
];

// Post whose copy lives in src/content/pinnacle-post.json (shared with posts.tsx).
{
  const p = JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'content', 'pinnacle-post.json'), 'utf-8'));
  POSTS.push({
    slug: p.slug, title: p.title, seoTitle: p.seoTitle, description: p.description,
    author: p.author, datePublished: p.datePublished, faq: p.faq,
    noscriptHtml: `<h1>${p.title}</h1>
<p>By ${p.author}, ${p.dateFormatted}</p>
${p.body.join('\n')}`,
  });
}

// ---------------------------------------------------------------------------
// Build JSON-LD blocks
// ---------------------------------------------------------------------------
function articleSchema(post) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    author: { '@type': 'Person', name: post.author },
    datePublished: post.datePublished,
    publisher: {
      '@type': 'Organization',
      name: 'SteamWatch',
      url: DOMAIN,
    },
    mainEntityOfPage: `${DOMAIN}/blog/${post.slug}`,
  });
}

function faqSchema(post) {
  if (!post.faq || post.faq.length === 0) return '';
  const obj = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faq.map((q) => ({
      '@type': 'Question',
      name: q.question,
      acceptedAnswer: { '@type': 'Answer', text: q.answer },
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;
}

// ---------------------------------------------------------------------------
// Static pages — data (path, meta, JSON-LD, page HTML in `noscriptHtml`)
// ---------------------------------------------------------------------------
// Use the same fixture, model and component as the interactive calculator.
const renderer = await createServer({ configFile: false, root: resolve(__dirname, '..'),
  esbuild: { jsx: 'automatic' }, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
let workedExample;
let closingLinesGuide;
let predictorGuide;
let xgTablesCard;
let xgTablesTeamLink;
const sharpSideCards = {};
const sharpSideLinks = {};
try {
  const { default: Example } = await renderer.ssrLoadModule('/src/components/WorkedPredictorExample.tsx');
  workedExample = renderToStaticMarkup(createElement(Example));
  const guides = await renderer.ssrLoadModule('/src/components/ResearchPageGuide.tsx');
  closingLinesGuide = renderToStaticMarkup(createElement(guides.ClosingLinesGuide));
  predictorGuide = renderToStaticMarkup(createElement(guides.PredictorGuide));
  const { XGTablesCard, XGTablesContextLink } = await renderer.ssrLoadModule('/src/components/XGTables.tsx');
  xgTablesCard = renderToStaticMarkup(createElement(XGTablesCard));
  xgTablesTeamLink = renderToStaticMarkup(createElement(XGTablesContextLink, { placement: 'contextual-team-pnl' }));
  const { SharpSideSoccerCard, SharpSideSoccerContextLink } = await renderer.ssrLoadModule('/src/components/SharpSideSoccer.tsx');
  for (const placement of ['homepage', 'pro']) {
    sharpSideCards[placement] = renderToStaticMarkup(createElement(SharpSideSoccerCard, { placement }));
  }
  for (const placement of ['predictor', 'closing-lines', 'dropping-odds']) {
    sharpSideLinks[placement] = renderToStaticMarkup(createElement(SharpSideSoccerContextLink, { placement }));
  }
  // The dynamic Dropping Odds renderer uses the same component's HTML.
  mkdirSync(resolve(DIST, 'data'), { recursive: true });
  writeFileSync(resolve(DIST, 'data', 'sharp-side-soccer.json'), JSON.stringify(sharpSideLinks), 'utf-8');
} finally {
  await renderer.close();
}
const PAGES = [
  {
    path: 'pro', title: PRO.title, description: PRO.description,
    noscriptHtml: `<h1>SteamWatch Pro: football research membership</h1>
<p>€19.99 per month, or €149 per year. Renews automatically. Secure checkout with Stripe.</p>
<h2>Spot the move. Build your view.</h2>
<p>The market tells you what moved. Pro gives you the tools to investigate why. Bring team form, expected goals, historical results and model pricing into your football research.</p>
<p><a href="/pro/demo">Try the free interactive Pro demo</a>: explore 12 research tools with real historical samples, no sign-up needed.</p>
${sharpSideCards.pro}
<h2>Inside your membership</h2>
<ul>${PRO.inclusions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
${PRO.benefits.map((b) => `<section><h2><a href="${b.href}">${esc(b.name)}</a></h2><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p></section>`).join('\n')}
<h2>Free to explore</h2><p>Follow the odds overview and explore public results and tool previews.</p>
<h2>Pro adds the detail</h2><p>Research form in depth, compare underlying performances, examine full team rankings and generate model prices.</p>
<h2>Before you join</h2>
${PRO.faqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n')}`,
  },
  {
    path: 'pro/demo',
    title: 'Explore SteamWatch | Try Our Football Research Tools',
    description: 'Swipe through SteamWatch’s football research tools. Try steam records, drifters, favourite–longshot bias, Form Lab and the Dixon–Coles model. No sign-up needed.',
    noscriptHtml: `<h1>Find your next angle.</h1>
<p>12 tools to read the market and research a match. Explore real historical samples, with no sign-up required.</p>
<h2>Read the market</h2><ul><li>Steam moves</li><li>Drifter records</li><li>Favourite–longshot bias</li><li>Odds movement</li><li>Closing lines</li></ul>
<h2>Build your view</h2><ul><li>Form Lab</li><li>Rolling xG</li><li>Dixon–Coles model</li></ul>
<h2>Go a little deeper</h2><ul><li>Team profit and loss</li><li>Club ratings</li><li>Manager ratings</li></ul>
<p>Fixed historical samples captured on 22 October 2026, not live prices. Pro and free tools are labelled separately. Model prices are reconstructed using historical inputs, not original pre-match forecasts or a proven betting edge. Enable JavaScript to swipe through cards and try the sample controls.</p>
<p><a href="/pro">Explore SteamWatch Pro</a>. €19.99 per month or €149 per year, renewing automatically.</p>`,
  },
  {
    path: 'steam-results',
    title: 'Football Steam Move Results and ROI | SteamWatch',
    description:
      'The full record of SteamWatch Pro steam alerts on football: every alert, the Pinnacle price when it fired, the result, win rate and P/L.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'SteamWatch Football Steam Move Results',
      description:
        'The full record of SteamWatch Pro steam alerts on football: every alert, the Pinnacle price when it fired, the result, win rate and P/L',
      url: `${DOMAIN}/steam-results`,
      temporalCoverage: '2025/..',
      creator: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
      keywords: ['steam moves', 'sharp money', 'football betting', 'line movement'],
    },
    noscriptHtml: `<h1>Steam Results</h1>
<div data-public-summary="steam-results"><!--live-public-summary--></div>
<p>Every steam alert sent to SteamWatch Pro members on Telegram since 1 September, followed through to the result. Each alert is logged at the price when it fired.</p>
<p>Alerts up to 30 November are 1 unit at the Pinnacle price. From 1 December stakes are 1 or 2 units, at the best bookmaker price recorded when the alert fired. Home, away and draw alerts all count. Alerts on matches still to finish are added once the result is in. Past results are no guarantee of future results.</p>
<p>The interactive table refreshes every minute, with league and last-30-day filters. Pro members also get team rankings.</p>
<p><a href="https://www.steamwatch.io/steam-results">Steam Results</a> · <a href="https://www.steamwatch.io/drifters">Drifters</a> · <a href="https://www.steamwatch.io">Back to SteamWatch</a></p>`,
  },
  {
    path: 'tools/hedge-calculator',
    title: 'Football Hedge Calculator | SteamWatch',
    description:
      'Work out the stake on the opposite side that locks in the same profit whichever way an open football bet settles, at decimal odds.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Football Hedge Calculator',
      url: `${DOMAIN}/tools/hedge-calculator`,
      description:
        'Calculate optimal hedge bet sizes for football wagers with real-time calculations',
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    },
    noscriptHtml: `<h1>Hedge Calculator</h1>
<p class="pr-lead">The Hedge Calculator works out how much to stake on the opposing outcome so that an open bet returns the same profit whichever way it settles. Enter the original stake and decimal price, then the current decimal price on the other side, and it returns the hedge stake, the total outlay and the guaranteed profit. You can also enter your own hedge amount to see the profit or loss on each outcome.</p>
<h2>How the numbers are calculated</h2>
<p>The equal-profit hedge stake is the original stake multiplied by the original price, divided by the current price of the opposing outcome. That makes the payout identical on both results. The guaranteed profit is that payout minus both stakes, and it is negative when the price has not moved far enough, which tells you the hedge would only reduce a loss rather than lock in a gain. Prices are decimal only. A three-way market cannot be fully covered with one bet, so the calculator treats the hedge as the direct opposite of the original selection.</p>
<h2>When a hedge exists</h2>
<p>A profitable hedge only exists once the price you took has shortened, which is the movement SteamWatch records on every match page. Hedging trades expected value for certainty: the second bet carries the bookmaker's margin, so a hedge placed at a fair price costs little, and one placed at a wide price costs more.</p>
<h2>Related</h2>
<p>The <a href="/tools/bet-calculator">Bet Calculator</a> handles returns on singles and accumulators, and the <a href="/">live movers</a> show where prices are moving right now.</p>`,
  },
  {
    path: 'about',
    title: 'About Neil Mac, Betting Analyst | SteamWatch',
    description:
      "Neil Mac is a football betting analyst with 20+ years' experience and 7,800+ tracked bets. He built SteamWatch to track steam moves and closing lines.",
    ogType: 'website',
    jsonLd: OWNERSHIP,
    noscriptHtml: `<h1>About Neil Mac — Football Betting Analyst & SteamWatch Founder</h1>
<p>Neil Mac is a professional football betting analyst with over 20 years of experience in sports betting markets. He has worked with Paddy Power, Oddschecker, and Covers.com.</p>
<h2>Track Record</h2>
<p>7,800+ bets tracked, +464 units profit, 4%+ ROI. All results independently tracked and publicly verifiable.</p>
<h2>What is SteamWatch?</h2>
<p>SteamWatch tracks sharp money movement across major European football betting markets using Pinnacle odds data updated every 15 minutes. Features include Biggest Movers, Syndicate Moves with Telegram alerts, Steam Results with P/L tracking, Closing Line Analysis, Rolling xG, and a Dixon-Coles Match Prediction Model.</p>
<h2>Other projects</h2>
<p>SteamWatch is built by <a href="/about">Neil Macdonald (Neil Mac)</a>, who runs <a href="https://www.sharpsidesoccer.com/">Sharp Side Soccer</a> with Will White and also builds <a href="https://amiup.io/">Am I Up</a> and <a href="https://www.xgtables.io/">xGTables</a>.</p>
<h2>Find Neil Mac</h2>
<ul>
<li><a href="https://www.sharpsidesoccer.com/">Sharp Side Soccer (Substack)</a></li>
<li><a href="https://x.com/NeilMac555">X / Twitter</a></li>
<li><a href="/pro">Pro Telegram Alerts</a></li>
</ul>
<p><a href="https://www.steamwatch.io">Back to SteamWatch</a></p>`,
  },
  {
    path: 'closing-lines',
    title: 'Pinnacle Closing Odds History for Football | SteamWatch',
    description:
      'Compare Pinnacle opening and closing odds for football: 1X2, Asian handicaps and totals. Browse by league and matchweek, then view the price history.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'SteamWatch Closing Line Analysis',
      description:
        'Opening vs closing odds comparison across major European football leagues',
      url: `${DOMAIN}/closing-lines`,
      temporalCoverage: '2025/..',
      creator: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
    },
    noscriptHtml: `<h1>Pinnacle Closing Odds History</h1>
${closingLinesGuide}
<div data-public-summary="closing-lines"><!--live-public-summary--></div>
${sharpSideLinks['closing-lines']}
<p class="pr-lead">An archive of Pinnacle closing prices. For every finished match SteamWatch tracks it lists the last price recorded before kickoff on the 1X2 market, the Asian handicap (line and both prices) and the totals market (line, over and under), grouped by league and matchweek. The opening price sits beside each close, so the movement is visible in one row.</p>
<h2>Where the data comes from</h2>
<p>Prices are Pinnacle's, taken from The Odds API. Collection becomes more frequent near kickoff. The closing line is the final snapshot captured before the recorded kickoff time. The capture time and the number of minutes before kickoff are stored with it. Nothing is back-filled from other bookmakers.</p>
<h2>How to read the numbers</h2>
<p>All prices are decimal. The implied probability of a price is 100 divided by the price. The three 1X2 implied probabilities sum to a little over 100%, and the excess is Pinnacle's margin, typically two to three points on these leagues. Open-to-close movement is best read in implied-probability points rather than raw odds: 1.50 to 1.40 adds 4.76 percentage points, while 5.00 to 4.00 adds 5.00 points. The <a href="/blog/how-to-read-closing-lines-in-football-betting">guide to reading closing lines</a> covers this in more detail, and <a href="/blog/what-is-closing-line-value-in-football-betting">closing line value</a> explains why the close is the benchmark most bettors measure against.</p>
<h2>Current coverage</h2>
<p>Leagues covered: Premier League, EFL Championship, La Liga, Bundesliga, Serie A, Ligue 1, Champions League, Europa League, Conference League and the UEFA Nations League. Use the <a href="/closing-lines?league=soccer_uefa_champs_league">Champions League filter</a> to view its archive.</p>`,
  },
  {
    path: 'tools/match-predictor',
    title: 'Dixon-Coles Football Model & Calculator | SteamWatch',
    description:
      'Use the Dixon-Coles football model and calculator to turn team xG into match probabilities and fair odds for 1X2, BTTS, Asian handicaps and totals.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Dixon-Coles Football Model & Calculator | SteamWatch',
      url: `${DOMAIN}/tools/match-predictor`,
      description:
        'Dixon-Coles adjusted Poisson model for football match probability predictions',
      applicationCategory: 'SportsApplication',
      operatingSystem: 'Web',
    },
    noscriptHtml: `<h1>Dixon-Coles Football Model &amp; Calculator</h1>
${predictorGuide}
<h2 id="model-inputs">What goes in</h2>
<p>Use each team's last 20 completed league matches, home and away combined. Continue into the previous season if needed. Enter xG for and against per match, goals conceded per match and games sampled. Use the same sample for penalties, set pieces and shots. The optional recent-form adjustment uses the last six league matches.</p>
${workedExample}
${sharpSideLinks.predictor}
<h2>How the numbers are calculated</h2>
<p>The model gives half weight to estimated penalty xG and discounts set pieces when a breakdown is supplied. It blends each team's sample with its recent form, then adjusts for the opponent, league scoring rate and home advantage. These goal estimates feed a Dixon–Coles score grid. The calculator adjusts draw probabilities and sums the grid for each market. Fair decimal odds are 1 divided by the resulting probability.</p>
<h2>Where the league constants come from</h2>
<p>Average goals per team and the home advantage ratio are recomputed every Monday from finished matches in the current season and the last three completed seasons, weighted towards the most recent. {{HEADLINE}}</p>
<p>Treat its fair odds as a baseline to set against the Pinnacle price.</p>`,
  },
  {
    path: 'tools/club-ratings',
    title: 'European Club Ratings | SteamWatch',
    description:
      'Weekly strength ratings on one European scale for the top five leagues and UEFA competitions, with rank and score changes each week.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'WebApplication',
      name: 'SteamWatch Club Ratings', url: `${DOMAIN}/tools/club-ratings`,
      applicationCategory: 'SportsApplication', operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    },
    noscriptHtml: `<h1>Club Ratings</h1>
<p class="pr-lead">A single strength score for every club in the top five European leagues and the UEFA club competitions, placed on one common scale and grouped into six tiers, from Elite (1850 and above) to Lower rated (below 1350). Each club shows its rank, its score, and the change in both since the previous week. The common scale is what lets an English club be compared directly with a Spanish one.</p>
<h2>How the numbers are calculated</h2>
<p>The score combines published club strength ratings with match-level non-penalty expected goals from Sportmonks, weighted so that recent matches count for more than older ones, and balanced so that a single result does not dominate. The individual sources and weights are not published. Small gaps between clubs should be read as close calls. Odds play no part in the score.</p>
<h2>When it updates</h2>
<p>A new table is published once a week, after Monday 12:00 UTC. If the update is late, the page says so and keeps showing the last published table.</p>
<h2>Community moves</h2>
<p>Readers can vote a club higher or lower. Once at least five voters reach 80% agreement, the club moves one place in the displayed order, never more, and the move is marked against the club. Votes expire after 30 days, and a move reverses if its support falls away. Scores and tiers stay as the model set them, so a community move can place a slightly lower score above a higher one.</p>
<h2>Current table</h2>
<p>{{HEADLINE}} The closing prices the market set for each club's matches are in <a href="/closing-lines">Closing Lines</a>, and the market's long-run verdict on each club is in <a href="/team-pnl">Team P/L</a>.</p>`,
  },
  {
    path: 'tools/rolling-xg',
    title: 'Rolling xG Tables by Team | SteamWatch',
    description:
      'Rolling 5 and 10 match total xG for and against for every top-five-league club, with last season joined on so windows start full.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'SteamWatch Rolling xG',
      url: `${DOMAIN}/tools/rolling-xg`,
      description:
        'Rolling expected goals trends for teams across major European football leagues',
      applicationCategory: 'SportsApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    },
    noscriptHtml: `<h1>Rolling xG</h1>
<p class="pr-lead">This page charts each club's total expected goals, including penalties, for and against as a rolling average over its last five or ten league matches, so a change in underlying performance is visible before it shows up in results. A trend line is fitted to each series, and the latest rolling figures are shown as a summary.</p>
<h2>Where the data comes from</h2>
<p>Sportmonks supplies total xG for and against in the Premier League, La Liga, Bundesliga, Serie A and Ligue 1. The data refreshes daily at 06:45 UTC. Only completed league matches enter the chart. If either team's xG is missing, windows containing that match are left blank.</p>
<h2>How the numbers are calculated</h2>
<p>The rolling figure at any match is the plain average of the previous five or ten matches' total xG for, and separately against. To keep the window full at the start of a season, the full previous season is joined on to the front of each club's series and marked on the chart, so a five-game window on matchday two includes the last three games of the season before. Promoted clubs have no top-flight history and start from their first match. The trend line is a least-squares fit over the plotted window.</p>
<h2>Current coverage</h2>
<p>{{HEADLINE}} Rolling xG is a form view and feeds no odds calculation on this site. The closing prices the market set for the same matches are in the <a href="/closing-lines">closing-line archive</a>.</p>`,
  },
  {
    path: 'steam-map',
    title: 'Team Steam Map: Who Gets Backed, Who Drifts | SteamWatch',
    description:
      'Which football teams the market keeps backing and which keep drifting before kickoff, with the return at the closing price and the goals lines that move. Top five leagues.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'SteamWatch Team Steam Map',
      description:
        'Per-team record of Pinnacle price moves before kickoff across the top five European football leagues',
      url: `${DOMAIN}/steam-map`,
      publisher: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
    },
    noscriptHtml: `<h1>Team Steam Map | SteamWatch</h1>
<p>Some teams are backed week after week. Others keep drifting. The Team Steam Map counts both for every club in the Premier League, La Liga, Serie A, Bundesliga and Ligue 1 this season, and sets them against what backing that club at the Pinnacle closing price has returned.</p>
<p>Members see a chart of every team, the goals lines that keep rising or falling, and the coming week's fixtures with both teams' records beside them. The page updates daily.</p>
<p>The Team Steam Map is part of <a href="https://www.steamwatch.io/pro">SteamWatch Pro</a>. It is a record of how prices have moved. It says nothing about why they moved, and past movement is no guarantee of future movement.</p>
<p><a href="https://www.steamwatch.io/steam-results">Steam Results</a> · <a href="https://www.steamwatch.io/dropping-odds">Dropping Odds</a> · <a href="https://www.steamwatch.io">Back to SteamWatch</a></p>`,
  },
  {
    path: 'drifters',
    title: 'Football Drifters: Odds That Lengthened | SteamWatch',
    description:
      'Selections whose odds lengthened before kickoff, tracked to the result with win rates and P/L. The other side of steam, across the major European leagues.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'SteamWatch Football Drifters',
      description:
        'Selections whose odds lengthened before kickoff across major European football leagues, with outcomes recorded',
      url: `${DOMAIN}/drifters`,
      temporalCoverage: '2025/..',
      creator: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
      keywords: ['drifters', 'odds drift', 'football betting', 'line movement'],
    },
    noscriptHtml: `<h1>Drifters | SteamWatch</h1>
<div data-public-summary="drifters"><!--live-public-summary--></div>
<p>Current-season team selections whose Pinnacle 1X2 price lengthened by at least 3 percentage points from the first recorded quote, observed in the final two hours before kickoff.</p>
<p>Each team counts once per fixture, using its largest qualifying recorded move. P/L uses flat 1 unit stakes at that price. Draw selections are excluded; drawn matches lose a team win bet. Pending and interrupted fixtures are excluded from settled P/L.</p>
<p>The interactive table refreshes every minute and on tab return, with league, minimum-sample and last-30-day filters. The public season summary is available without JavaScript. Team rankings require at least three settled selections.</p>
<p>This describes all qualifying recorded team movements, independently of Telegram delivery. Largest-move returns are a descriptive record, not a first-alert betting strategy.</p>
<p><a href="https://www.steamwatch.io/steam-results">Steam Results</a> · <a href="https://www.steamwatch.io/drifters">Drifters</a> · <a href="https://www.steamwatch.io">Back to SteamWatch</a></p>`,
  },
  {
    path: 'team-pnl',
    title: 'Team P/L: Blind Back and Fade Returns | SteamWatch',
    description:
      'What backing or fading every club in every match at Pinnacle closing prices returned, by season and venue, since 2021/22.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'SteamWatch Team Profit/Loss Records',
      description:
        'Blind back and fade profit/loss for every tracked team, computed from Pinnacle closing prices, split by season and venue',
      url: `${DOMAIN}/team-pnl`,
      temporalCoverage: '2025/..',
      creator: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
      keywords: ['team profit loss', 'back and fade', 'football betting', 'closing prices'],
    },
    noscriptHtml: `<h1>Team P/L</h1>
<p class="pr-lead">For every club in the tracked leagues, this page shows what a flat stake on that team in every one of its matches would have returned at Pinnacle closing prices, and what the opposite bet, fading the team, would have returned. Each is split by season and by venue, so home and away records are visible separately.</p>
<h2>How the numbers are calculated</h2>
<p>Backing a team means a flat stake, 50 units by default and adjustable on the page, on it to win at the Pinnacle closing 1X2 price. A win returns the stake times the price; a draw or defeat loses the stake. Fading a team means the same stake on the Double Chance against it, priced by combining the other two Pinnacle closing prices (1 divided by the sum of their implied probabilities). Profit and loss is the sum across matches, and ROI is that sum divided by the total staked.</p>
<h2>Where the data comes from</h2>
<p>Results and closing prices for 2021/22 to January 2026 are the Pinnacle closing columns from football-data.co.uk. From February 2026 the closing price is SteamWatch's own capture from The Odds API: the last Pinnacle snapshot before kickoff. For the roughly 200 matches between the two sources, where neither has a Pinnacle price, the Betfair Exchange closing price stands in. Results are re-imported every Monday and prices filled the same morning.</p>
<h2>A current figure</h2>
<p>{{HEADLINE}} The same closing prices drive <a href="/longshot-bias">Longshot Bias</a>, which asks the same question of favourites and underdogs as groups rather than of individual clubs.</p>${xgTablesTeamLink}`,
  },
  {
    path: 'longshot-bias',
    title: 'Longshot Bias: Favourite vs Underdog ROI | SteamWatch',
    description:
      'What backing every favourite, underdog or draw at Pinnacle closing prices returned since 2021/22, by odds band, league, season and club.',
    ogType: 'website',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: 'SteamWatch Longshot Bias: blind favourite, underdog and draw returns at Pinnacle closing prices',
        description:
          'Flat-stake yield from backing every favourite, underdog and draw at Pinnacle closing 1X2 prices across the Premier League, La Liga, Bundesliga, Serie A and Ligue 1, in data-driven odds bands, filterable by league, season, venue and club. From 2021/22, updated automatically.',
        url: `${DOMAIN}/longshot-bias`,
        temporalCoverage: '2021-08/..',
        spatialCoverage: 'England, Spain, Germany, Italy, France',
        creator: { '@type': 'Person', name: 'Neil Mac', url: `${DOMAIN}/about` },
        keywords: ['favourite-longshot bias', 'football betting', 'underdog ROI', 'Pinnacle closing odds', 'blind backing favourites'],
        variableMeasured: ['flat-stake yield by odds band', 'median closing odds', 'cumulative profit in units', 'per-club ROI as favourite and as underdog'],
      },
    ],
    noscriptHtml: `<h1>Favourite–Longshot Bias</h1>
<div data-public-summary="longshot-bias"><!--live-public-summary--></div>
<p>The table shows the current record for five European leagues combined. Explore individual clubs, venues, leagues and seasons in the filters.</p>
<h2>Historical study through August 2026</h2>
<p>The original 8,867-match study found a +0.2% return backing favourites, −10.5% backing underdogs and −2.0% backing the draw. <a href="/blog/favourite-longshot-bias-in-football-betting">Read the dated study and its odds bands</a>.</p>
<p>Odds bands are terciles of the filtered data (equal match counts per band). The favourite is whichever side closed shorter. Backing the favourite or the underdog loses on a draw. Prices are football-data.co.uk's Pinnacle closes to January 2026 and SteamWatch's own Pinnacle closing-line capture from February 2026, with the Betfair Exchange close standing in for the roughly 200 matches between the two. Every league, season and team view is free to explore. Confirmed results refresh automatically.</p>
<p><a href="https://www.steamwatch.io/blog/favourite-longshot-bias-in-football-betting">Read the full breakdown</a> · <a href="https://www.steamwatch.io">Back to SteamWatch</a></p>`,
  },
];

// ---------------------------------------------------------------------------
// Extra static pages (2026-09-29): routes that previously fell back to the
// homepage template. Same shape as PAGES; `contentHtml` is real page HTML.
// ---------------------------------------------------------------------------
PAGES.push(
  {
    path: 'in-play-jumps',
    robots: 'noindex, follow',
    title: 'In-Play Jumps: Pinnacle Close vs Polymarket | SteamWatch',
    description:
      'The gap between the Pinnacle closing line and Polymarket\'s first five minutes of in-play trading, match by match, in implied-probability points.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'SteamWatch In-Play Jumps',
      description: 'Per-match gap between the Pinnacle 1X2 closing line and the Polymarket price in the first five minutes after kickoff, in implied-probability percentage points.',
      url: `${DOMAIN}/in-play-jumps`,
      creator: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
      keywords: ['in-play odds', 'closing line', 'Polymarket', 'football betting'],
    },
    noscriptHtml: `<h1>In-Play Jumps</h1>
<p>Where the market went in the first five minutes after kickoff. For every tracked match SteamWatch records the Pinnacle closing 1X2 price and the first Polymarket price once in-play trading opens, then reports the gap between them in implied-probability percentage points.</p>
<h2>What the table shows</h2>
<ul>
  <li>The Pinnacle close for the side in question, as an implied probability.</li>
  <li>The Polymarket price at roughly T+5 minutes, as an implied probability.</li>
  <li>The gap in percentage points. A large positive gap means the in-play market priced the side higher than the close; a large negative gap means lower.</li>
</ul>
<p>The page reports observed prices only. It does not claim to know why a price moved. Match-level price histories are on each match page; the closing-line archive is at <a href="${DOMAIN}/closing-lines">Closing Lines</a>.</p>`,
  },
  {
    path: 'tools/bet-calculator',
    title: 'Bet Calculator: Singles to Accumulators | SteamWatch',
    description:
      'Free bet calculator for singles, doubles, trebles and accumulators. Enter fractional, decimal or American odds and a stake to see the return and profit.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'SteamWatch Bet Calculator',
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web',
      url: `${DOMAIN}/tools/bet-calculator`,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      description: 'Calculates returns for singles, doubles, trebles and accumulators from fractional, decimal or American odds.',
    },
    noscriptHtml: `<h1>Bet Calculator</h1>
<p>Work out the return and profit on a single, double, treble or accumulator. Enter each selection's odds in fractional, decimal or American format, set your stake, and the calculator shows the total return, the profit, and the combined odds.</p>
<h2>How accumulator returns are calculated</h2>
<p>Each selection's decimal odds are multiplied together to give the combined price, and the stake is multiplied by that combined price to give the return. Fractional odds convert to decimal by dividing the numerator by the denominator and adding 1 (5/2 is 3.50). Positive American odds convert as odds divided by 100 plus 1 (+150 is 2.50); negative American odds as 100 divided by the absolute value plus 1 (-200 is 1.50).</p>
<p>Also on SteamWatch: the <a href="${DOMAIN}/tools/hedge-calculator">Hedge Calculator</a> for locking in a profit or limiting a loss on an open bet.</p>`,
  },
  {
    path: 'tools/research-lab',
    title: 'Research Lab: Football Results and Pinnacle Returns | SteamWatch',
    description: 'Explore the public English clubs in Europe report, then use Pro to ask club questions, check every fixture and follow future results.',
    ogType: 'website',
    noscriptHtml: '<h1>Research Lab</h1><p>Explore English clubs at home in Europe in 2026/27. Enable JavaScript to load the current report and its individual fixtures.</p>',
  },
  {
    path: 'tools/form-lab',
    title: 'Form Lab: Football Form and Cover Rates | SteamWatch',
    description:
      'Compare football form across the top leagues: results by opponent strength, goal patterns, handicap cover rates, home and away splits and rolling xG.',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: 'SteamWatch Form Lab',
      url: `${DOMAIN}/tools/form-lab`,
      description: 'League-wide form tables with opponent-strength filters, handicap cover rates, home/away splits and rolling expected goals for the top European leagues.',
      creator: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
      keywords: ['football form', 'Asian handicap cover', 'home away split', 'expected goals'],
    },
    noscriptHtml: `<h1>Form Lab</h1>
<p class="pr-lead">Form, the way the market measures it. Form Lab lays out every club's recent results against the closing price it was given: how often it covered the Asian handicap, how it did against strong and weak opposition, its home and away splits, its goal patterns, and its rolling expected goals.</p>
<h2>What you can compare</h2>
<ul>
  <li>Results and handicap cover rates over the last 5, 10 or 20 league matches, sortable by any column.</li>
  <li>An opponent-strength filter based on rolling 20-match strength, so a run against the bottom half reads differently from a run against the top six.</li>
  <li>Home and away splits side by side, with promoted clubs marked and their samples limited to the current season.</li>
  <li>Rolling non-penalty expected goals for and against.</li>
</ul>
<p>A public sample is free; every competition, filter and view is available with SteamWatch Pro. See also <a href="/tools/rolling-xg">Rolling xG</a>, <a href="/team-pnl">Team P/L</a> and <a href="/longshot-bias">Longshot Bias</a>.</p>`,
  },
);

// /pinnacle-line-moves: copy mirrors src/pages/PinnacleLineMovesPage.tsx.
PAGES.push({
  path: 'pinnacle-line-moves',
  title: 'Pinnacle Line Movement Tracker for Football | SteamWatch',
  description:
    'Track Pinnacle line moves in football: opening and current prices, the biggest 48-hour moves, closing lines and a public record of what happened next.',
  ogType: 'website',
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Pinnacle Line Movement Tracker for Football',
    description: 'How SteamWatch tracks Pinnacle line moves in football: 1X2, Asian Handicap and Totals prices recorded roughly every 15 minutes from open to kickoff.',
    url: `${DOMAIN}/pinnacle-line-moves`,
    publisher: { '@type': 'Organization', name: 'SteamWatch', url: DOMAIN },
    about: ['Pinnacle odds', 'line movement', 'steam moves', 'football betting'],
  },
  noscriptHtml: `<h1>Pinnacle Line Movement Tracker</h1>
<p>SteamWatch tracks Pinnacle line moves in football. It records Pinnacle's 1X2, Asian Handicap and Totals prices roughly every 15 minutes, from the opening price to kickoff, and shows which prices have moved most. It then keeps a public record of what happened after each move.</p>
<h2>The biggest Pinnacle moves right now</h2>
<p>{{HEADLINE}} The full live list is on <a href="/dropping-odds">Dropping Odds</a>.</p>
<h2>What you can track</h2>
<ul>
  <li><a href="/">Live odds and biggest movers</a>: every tracked match with its current Pinnacle price and the largest moves of the last 48 hours.</li>
  <li><a href="/dropping-odds">Dropping Odds</a>: the upcoming fixtures whose Pinnacle price has shortened most, with opening price, current price and the change in implied probability.</li>
  <li>Match pages: the full open-to-kickoff price history for 1X2, Asian Handicap and Totals.</li>
  <li><a href="/closing-lines">Closing Lines</a>: the Pinnacle closing price for every finished match, with the opening price beside it.</li>
  <li><a href="/steam-results">Steam Results</a> and <a href="/drifters">Drifters</a>: every alerted move followed through to a result, with win rates and profit and loss.</li>
</ul>
<h2>Which competitions are covered</h2>
<p>Premier League, EFL Championship, La Liga, Bundesliga, Serie A, Ligue 1, Champions League, Europa League, Conference League and the UEFA Nations League. SteamWatch covers football only.</p>
<h2>How the tracking works</h2>
<p>Prices come from Pinnacle through The Odds API. SteamWatch stores a snapshot roughly every 15 minutes, so a move shows up within about a quarter of an hour of happening. The closing line is the last snapshot before kickoff. On SteamWatch a steam move means a shift of 3 or more percentage points in implied probability on one outcome before kickoff.</p>
<p>SteamWatch reports what moved and what happened next. It does not claim to know why a price moved.</p>
<h2>What is free and what is Pro</h2>
<p>Live odds, the biggest movers, Dropping Odds, Closing Lines and every match price history are free and need no account. <a href="/pro">SteamWatch Pro</a> costs €19.99 per month, or €149 a year. It adds Telegram alerts for selected pre-kickoff moves, plus the full team rankings on Steam Results and Drifters and the research tools.</p>
<h2>Who it is for, and who it is not for</h2>
<p>SteamWatch suits football bettors who want to see where the Pinnacle price has gone before kickoff and judge moves against a tracked record. It is not the right tool if you need other sports, prices from many bookmakers side by side, or second-by-second updates.</p>
<p>For a wider view of the options, read <a href="/blog/best-sites-for-tracking-pinnacle-line-moves">the best sites for tracking Pinnacle line moves</a>. Background reading: <a href="/blog/what-are-steam-moves-in-football-betting">what steam moves are</a> and <a href="/blog/how-to-read-closing-lines-in-football-betting">how to read closing lines</a>.</p>`,
});

// ---------------------------------------------------------------------------
// Build-time headline figures for the static copy. Pulled from the live API
// so each page carries one current number; each has a plain fallback so an
// API blip can't fail the build or leave a template token on the page.
// ---------------------------------------------------------------------------
async function fetchJson(path) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    const r = await fetch(`${DOMAIN}${path}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}
const today = new Date().toISOString().slice(0, 10);
const fmtN = (n) => Number(n).toLocaleString('en-GB');
const HEADLINE = {};
{
  const pnl = await fetchJson('/api/team-pnl?league=soccer_epl');
  const allRows = (pnl?.rows || []).filter((r) => r.season === 'all' && r.back?.overall?.matches >= 100);
  const best = allRows.sort((a, b) => b.back.overall.roi - a.back.overall.roi)[0];
  HEADLINE['team-pnl'] = best
    ? `Across ${fmtN(best.back.overall.matches)} Premier League matches since 2021/22, backing ${best.team} in every one at the closing price returned ${best.back.overall.roi > 0 ? '+' : ''}${best.back.overall.roi.toFixed(1)}% on turnover, the best blind-back record in the league as of ${today}.`
    : 'Every club in the Premier League has a full record since 2021/22.';
  const lc = await fetchJson('/api/league-constants');
  const epl = (lc?.constants || []).find((c) => c.league === 'soccer_epl');
  HEADLINE['tools/match-predictor'] = epl
    ? `For the Premier League the current constants are ${epl.avg_goals_per_team.toFixed(2)} goals per team per match and a home advantage ratio of ${epl.home_away_ratio.toFixed(2)}, from ${fmtN(Math.round(epl.sample_matches))} matches (computed ${String(epl.computed_at).slice(0, 10)}).`
    : 'Each league has its own scoring rate and home advantage.';
  const teams = await fetchJson('/api/rolling-xg/teams?league=soccer_epl');
  const first = teams?.teams?.[0];
  const xg = first ? await fetchJson(`/api/rolling-xg?league=soccer_epl&team=${encodeURIComponent(first)}`) : null;
  const lastPt = xg?.data?.length ? xg.data[xg.data.length - 1] : null;
  HEADLINE['tools/rolling-xg'] = teams?.teams?.length
    ? `${teams.teams.length} Premier League clubs have data this season${lastPt ? `, with matches through ${String(lastPt.match_date).slice(0, 10)} on record` : ''} as of ${today}.`
    : 'All five leagues are covered.';
  const m = null; // hedge-calculator: no live example (Neil, 29 Sep 2026)
  HEADLINE['tools/hedge-calculator'] = m
    ? `For example, as of ${today} the largest current move on the site is ${m.outcome_name} in ${m.home_team} v ${m.away_team}, from ${Number(m.opening_odds).toFixed(2)} at open to ${Number(m.current_odds).toFixed(2)} now; a bet taken at the opening price could be hedged at the current one.`
    : 'The live movers show where prices are moving.';
  const mv = (await fetchJson('/api/biggest-movers?limit=1'))?.[0];
  HEADLINE['pinnacle-line-moves'] = mv
    ? `As of ${today}, the largest move on the site is ${esc(mv.outcome_name)} in ${esc(mv.home_team)} v ${esc(mv.away_team)} (${esc(mv.league_name)}), from ${Number(mv.opening_odds).toFixed(2)} at open to ${Number(mv.current_odds).toFixed(2)} now.`
    : 'The live table shows the largest moves of the last 48 hours.';
  const cr = await fetchJson('/api/club-ratings');
  const top = cr?.teams?.find((t) => t.rank === 1);
  HEADLINE['tools/club-ratings'] = top
    ? `In the table published ${String(cr.published_at).slice(0, 10)}, ${top.name} rank first with a score of ${Math.round(top.score)}.`
    : 'The table is republished every Monday.';
}

// ---------------------------------------------------------------------------
// Route manifest check — src/routes.json is the single source of truth.
// App.tsx must declare exactly those routes, and every public route must
// have a prerender entry. Either mismatch fails the build, so a new page
// cannot ship and 404 in production because a list was forgotten.
// ---------------------------------------------------------------------------
const ROUTES = JSON.parse(readFileSync(resolve(__dirname, '..', 'src', 'routes.json'), 'utf-8'));
{
  const appSrc = readFileSync(resolve(__dirname, '..', 'src', 'App.tsx'), 'utf-8');
  const declared = new Set();
  for (const m of appSrc.matchAll(/<Route\s+(?:index|path="([^"]*)")/g)) {
    const raw = m[1] === undefined ? '' : m[1];
    if (raw === '/') continue; // the <Layout /> wrapper route, not a page
    declared.add(raw.replace(/\/:[^/]+$/, '/*'));
  }
  const expected = new Set([...ROUTES.public, ...ROUTES.dynamic, ...ROUTES.internal, ...ROUTES.redirects, ...(ROUTES.server_rendered || [])]);
  const missingFromRoutes = [...declared].filter((r) => !expected.has(r));
  const missingFromApp = [...expected].filter((r) => !declared.has(r));
  if (missingFromRoutes.length || missingFromApp.length) {
    console.error('\nROUTE MANIFEST MISMATCH (src/routes.json vs App.tsx)');
    if (missingFromRoutes.length) console.error('  declared in App.tsx but not in routes.json:', missingFromRoutes);
    if (missingFromApp.length) console.error('  in routes.json but not declared in App.tsx:', missingFromApp);
    process.exit(1);
  }
  const prerendered = new Set(['', 'blog', ...PAGES.map((p) => p.path)]);
  const noEntry = ROUTES.public.filter((r) => !prerendered.has(r));
  if (noEntry.length) {
    console.error('\nPUBLIC ROUTES WITHOUT A PRERENDER ENTRY:', noEntry, '\nAdd them to PAGES in scripts/prerender-blog.mjs.');
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Shell: nav + footer + inline CSS, shared by every prerendered page and by
// the backend's server-rendered match pages (written to dist/_shell.html).
// Plain CSS on .pr-* classes, so Tailwind's content scan can't purge it.
// Real visitors see this markup until the app mounts and replaces #root.
// ---------------------------------------------------------------------------
const NAV_LINKS = [
  ['/', 'Overview'],
  ['/steam-results', 'Steam Results'],
  ['/dropping-odds', 'Dropping Odds'],
  ['/closing-lines', 'Closing Lines'],
  ['/steam-map', 'Team Steam Map'],
  ['/drifters', 'Drifters'],
  ['/team-pnl', 'Team P/L'],
  ['/longshot-bias', 'Longshot Bias'],
  ['/tools/match-predictor', 'Tools'],
  ['/blog', 'Blog'],
  ['/about', 'About'],
  ['/pro', 'SteamWatch Pro'],
];
const TOOL_LINKS = [
  ['/tools/bet-calculator', 'Bet Calculator'],
  ['/tools/hedge-calculator', 'Hedging Calculator'],
  ['/tools/match-predictor', 'Match Model'],
  ['/tools/rolling-xg', 'Rolling xG'],
  ['/tools/form-lab', 'Form Lab'],
  ['/tools/club-ratings', 'Club Ratings'],
  ['/tools/manager-ratings', 'Manager Ratings'],
  ['/tools/research-lab', 'Research Lab'],
];

const SHELL_CSS = `
#root .pr{min-height:100vh;color:#e2e8f0;font-family:'Inter Tight','Inter',system-ui,-apple-system,sans-serif;background:linear-gradient(180deg,#0f172a 0%,#0c1220 100%)}
#root .pr-mono{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace}
#root .pr-header{position:sticky;top:0;background:rgba(15,23,42,.92);border-bottom:1px solid rgba(51,65,85,.5);backdrop-filter:blur(8px)}
#root .pr-wrap{max-width:80rem;margin:0 auto;padding:0 1rem}
#root .pr-bar{display:flex;align-items:center;gap:1rem;height:52px}
#root .pr-brand{display:flex;align-items:center;gap:.625rem;color:#e8edf0;font-weight:700;font-size:18px;letter-spacing:-.02em;text-decoration:none;flex-shrink:0}
#root .pr-brand img{width:28px;height:28px;border-radius:7px;display:block}
#root .pr-brand span{color:#8a94a0;font-weight:500}
#root .pr-nav{display:flex;flex-wrap:wrap;gap:.125rem;align-items:center}
#root .pr-nav a{padding:.375rem .625rem;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8;text-decoration:none;white-space:nowrap}
#root .pr-nav a:hover{color:#fff}
#root .pr-main{max-width:80rem;margin:0 auto;padding:1.5rem 1rem 3rem;line-height:1.6}
#root .pr-main h1{font-size:1.75rem;font-weight:700;color:#fff;letter-spacing:-.02em;margin:0 0 .75rem}
#root .pr-main h2{font-size:1.125rem;font-weight:700;color:#fff;margin:1.75rem 0 .5rem}
#root .pr-main h3{font-size:1rem;font-weight:600;color:#e2e8f0;margin:1.25rem 0 .5rem}
#root .pr-main p,#root .pr-main li{color:#cbd5e1;font-size:.9375rem;max-width:72ch}
#root .pr-main ul{padding-left:1.25rem}
#root .pr-main a{color:#22d3ee;text-decoration:none}
#root .pr-main a:hover{text-decoration:underline}
#root .pr-main table{border-collapse:collapse;width:100%;max-width:56rem;margin:1rem 0;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:.8125rem}
#root .pr-main th{text-align:left;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#64748b;padding:.5rem .75rem;border-bottom:1px solid rgba(51,65,85,.6)}
#root .pr-main td{padding:.5rem .75rem;border-bottom:1px solid rgba(51,65,85,.35);color:#e2e8f0;font-variant-numeric:tabular-nums}
#root .pr-main td.pr-num{text-align:right}
#root .pr-main .pr-up{color:#34d399}
#root .pr-main .pr-down{color:#f87171}
#root .pr-lead{font-size:1.0625rem;color:#e2e8f0;border-left:3px solid #22d3ee;padding-left:1rem;margin:1rem 0 1.5rem}
#root .pr-meta{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#64748b;margin-bottom:.5rem}
#root .pr-footer{border-top:1px solid rgba(51,65,85,.5);background:rgba(30,41,59,.5);padding:2rem 1rem;margin-top:2rem}
#root .pr-footer .pr-cols{max-width:80rem;margin:0 auto;display:grid;gap:1.5rem;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr))}
#root .pr-footer h4{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#64748b;margin:0 0 .5rem}
#root .pr-footer a{display:block;color:#94a3b8;text-decoration:none;font-size:.875rem;padding:.125rem 0}
#root .pr-footer a:hover{color:#fff}
#root .pr-footer .pr-note{max-width:80rem;margin:1.5rem auto 0;text-align:center;color:#64748b;font-size:.8125rem}
`.trim();

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const NAV_HTML = `<header class="pr-header"><div class="pr-wrap pr-bar">
<a class="pr-brand" href="/"><img src="/logos/mark-on-dark.svg" width="28" height="28" alt="">SteamWatch<span>.io</span></a>
<nav class="pr-nav" aria-label="Main">${NAV_LINKS.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav>
</div></header>`;

const FOOTER_HTML = `<footer class="pr-footer"><div class="pr-cols">
<div><h4>Data</h4>${[['/', 'Live odds & biggest movers'], ['/steam-results', 'Steam Results'], ['/dropping-odds', 'Dropping Odds'], ['/pinnacle-line-moves', 'Pinnacle Line Moves'], ['/steam-map', 'Team Steam Map'], ['/drifters', 'Drifters'], ['/closing-lines', 'Closing Lines'], ['/team-pnl', 'Team P/L'], ['/longshot-bias', 'Longshot Bias']].map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</div>
<div><h4>Leagues</h4><a href="/league/premier-league">Premier League</a><a href="/league/championship">EFL Championship</a><a href="/league/la-liga">La Liga</a><a href="/league/bundesliga">Bundesliga</a><a href="/league/ligue-1">Ligue 1</a><a href="/league/serie-a">Serie A</a><a href="/league/champions-league">Champions League</a><a href="/league/europa-league">Europa League</a><a href="/league/conference-league">Conference League</a></div>
<div><h4>Tools</h4>${TOOL_LINKS.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</div>
<div><h4>Blog</h4>${POSTS.map((p) => `<a href="/blog/${p.slug}">${esc(p.title)}</a>`).join('')}<a href="/blog">All posts</a></div>
<div><h4>SteamWatch</h4><a href="/pro">SteamWatch Pro membership</a><a href="/pro/demo">Pro demo</a><a href="/about">About Neil Mac</a><a href="/pro">Pro Telegram alerts</a><a href="https://x.com/Steamwatchio">@Steamwatchio on X</a></div>
</div><p class="pr-note">Pinnacle odds via The Odds API · updated every 15 minutes</p></footer>`;

// The Vite template, read once BEFORE the homepage overwrites dist/index.html.
const template = readFileSync(resolve(DIST, 'index.html'), 'utf-8');
if (!template.includes('<!-- prerender:head -->') || !template.includes('<!-- prerender:root -->')) {
  console.error('dist/index.html is missing the prerender markers (index.html was changed?)');
  process.exit(1);
}
// Hashed asset tags change every build: keep them from the built template,
// never hardcode. Used verbatim by the backend shell too.
const ASSET_TAGS = [...template.matchAll(/<(?:script type="module"[^>]*><\/script>|link rel="(?:stylesheet|modulepreload)"[^>]*>)/g)].map((m) => m[0]);
if (!ASSET_TAGS.some((t) => t.startsWith('<script'))) {
  console.error('No module script tag found in dist/index.html');
  process.exit(1);
}

/** Per-route head tags. Every tag the app re-declares through Helmet
 *  (title, description, canonical, robots, OG, Twitter) is marked
 *  data-prerender="1"; src/main.tsx removes those right before React
 *  mounts, and Helmet (React 19 native head hoisting in react-helmet-async
 *  v3, which does NOT dedupe against pre-existing tags) adds the page's
 *  own. Net effect: one of each before JS and after JS. JSON-LD is static
 *  and unmarked: the pages no longer emit schema through Helmet. */
function headTags({ title, description, url, ogType = 'website', jsonLd, robots }) {
  const blocks = Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [];
  return [
    `<title data-prerender="1">${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" data-prerender="1" />`,
    url ? `<link rel="canonical" href="${url}" data-prerender="1" />` : '',
    robots ? `<meta name="robots" content="${robots}" data-prerender="1" />` : '',
    `<meta property="og:type" content="${ogType}" data-prerender="1" />`,
    `<meta property="og:title" content="${esc(title)}" data-prerender="1" />`,
    `<meta property="og:description" content="${esc(description)}" data-prerender="1" />`,
    url ? `<meta property="og:url" content="${url}" data-prerender="1" />` : '',
    `<meta name="twitter:title" content="${esc(title)}" data-prerender="1" />`,
    `<meta name="twitter:description" content="${esc(description)}" data-prerender="1" />`,
    ...blocks.map((b) => `<script type="application/ld+json">${JSON.stringify(b)}</script>`),
  ].filter(Boolean).join('\n    ');
}

/** Full document: template + per-route head + styled static body. `app`
 *  false drops the bundle for pages with no React route (static_only). */
function renderPage({ head, contentHtml, app = true }) {
  let html = template.replace(/<title>[^<]*<\/title>\n?/, '');
  html = html.replace('<!-- prerender:head -->', `${head}\n    <style id="prerender-css">${SHELL_CSS}</style>`);
  html = html.replace('<!-- prerender:root -->', `<div class="pr">${NAV_HTML}<main class="pr-main">${contentHtml}</main>${FOOTER_HTML}</div>`);
  if (!app) for (const t of ASSET_TAGS) html = html.replace(t, '');
  return html;
}

function writePage(routePath, html) {
  const outDir = routePath ? resolve(DIST, ...routePath.split('/')) : DIST;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'index.html'), html, 'utf-8');
  console.log(`  ✓ /${routePath}`);
}

// ---------------------------------------------------------------------------
// Blog posts
// ---------------------------------------------------------------------------
for (const post of POSTS) {
  const url = `${DOMAIN}/blog/${post.slug}`;
  const jsonLd = [JSON.parse(articleSchema(post))];
  if (post.faq && post.faq.length) jsonLd.push({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
  });
  writePage(`blog/${post.slug}`, renderPage({
    head: headTags({ title: post.seoTitle || `${post.title} | SteamWatch`, description: post.description, url, ogType: 'article', jsonLd }),
    contentHtml: post.noscriptHtml,
  }));
}
console.log(`Pre-rendered ${POSTS.length} blog page(s).`);

// ---------------------------------------------------------------------------
// Blog index — a real list of the posts, newest first
// ---------------------------------------------------------------------------
{
  const sorted = [...POSTS].sort((a, b) => b.datePublished.localeCompare(a.datePublished));
  const items = sorted.map((p) => `<li><a href="/blog/${p.slug}">${esc(p.title)}</a><br><span class="pr-meta">${p.datePublished}</span> ${esc(p.description)}</li>`).join('\n');
  writePage('blog', renderPage({
    head: headTags({
      title: 'Blog | SteamWatch',
      description: 'Articles on steam moves, closing line value, drifters and the favourite-longshot bias in football betting, written from SteamWatch\'s own Pinnacle price data.',
      url: `${DOMAIN}/blog`,
      jsonLd: {
        '@context': 'https://schema.org', '@type': 'Blog', name: 'SteamWatch Blog', url: `${DOMAIN}/blog`,
        blogPost: sorted.map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: `${DOMAIN}/blog/${p.slug}`, datePublished: p.datePublished, author: { '@type': 'Person', name: p.author } })),
      },
    }),
    contentHtml: `<h1>Blog</h1><p>Explainers written from SteamWatch's own Pinnacle price data.</p><ul>${items}</ul>`,
  }));
}

// ---------------------------------------------------------------------------
// Static pages
// ---------------------------------------------------------------------------
for (const page of PAGES) {
  writePage(page.path, renderPage({
    head: headTags({ title: page.title, description: page.description, url: `${DOMAIN}/${page.path}`, ogType: page.ogType, jsonLd: page.jsonLd, robots: page.robots }),
    contentHtml: page.noscriptHtml.replace('{{HEADLINE}}', HEADLINE[page.path] ?? ''),
  }));
}
// Length audit: titles under 60 characters, descriptions under 155 (warn only,
// so older pages don't block a build; tighten to a failure once they're all in).
for (const p of [...PAGES, ...POSTS.map((x) => ({ path: `blog/${x.slug}`, title: x.seoTitle || `${x.title} | SteamWatch`, description: x.description }))]) {
  if (p.title.length >= 60 || p.description.length >= 155) console.warn(`  ! /${p.path}: title ${p.title.length} chars, description ${p.description.length} chars`);
}
console.log(`Pre-rendered ${PAGES.length + 1} static page(s).`);

// Public manager rankings, crawlable table, methodology and structured data.
const { renderManagerRatings } = await import('./prerender-manager-ratings.mjs');
renderManagerRatings({ dist: DIST, domain: DOMAIN, headTags, esc });

// ---------------------------------------------------------------------------
// Homepage — the last write, because it overwrites the template file
// ---------------------------------------------------------------------------
writePage('', renderPage({
  head: headTags({
    title: 'SteamWatch - Track the Biggest Odds Moves in Football Betting',
    description: 'Track the biggest odds moves and see what happened next. Real-time steam alerts, historical ROI, closing-line data and betting-market analysis for serious bettors.',
    url: `${DOMAIN}/`,
    jsonLd: [
      OWNERSHIP,
      {
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: [
          { '@type': 'Question', name: 'What is SteamWatch?', acceptedAnswer: { '@type': 'Answer', text: 'SteamWatch tracks the biggest odds moves in football betting markets and shows what happened next. It records Pinnacle odds roughly every 15 minutes across Europe\'s major leagues, highlights significant pre-kickoff price moves, and keeps a historical record of how those moves performed.' } },
          { '@type': 'Question', name: 'What is a steam move in football betting?', acceptedAnswer: { '@type': 'Answer', text: 'A steam move is a sudden, significant shift in a betting line. On SteamWatch it means an implied-probability move of 3 or more percentage points on an outcome before kickoff. SteamWatch reports the move and its outcome; it does not claim to know why the market moved.' } },
          { '@type': 'Question', name: 'Is SteamWatch free?', acceptedAnswer: { '@type': 'Answer', text: 'The core is free: live odds and biggest movers, the closing line archive, team profit/loss records, the full Longshot Bias explorer, and bet and hedge calculators. SteamWatch Pro adds real-time steam alerts in a private Telegram channel, the Dixon-Coles match predictor, rolling xG tables, the historical steam results directory and full Drifter rankings.' } },
          { '@type': 'Question', name: 'Which leagues does SteamWatch track?', acceptedAnswer: { '@type': 'Answer', text: 'Premier League, EFL Championship, La Liga, Bundesliga, Serie A, Ligue 1, and the UEFA Champions League, Europa League, Conference League and Nations League, using Pinnacle odds updated roughly every 15 minutes.' } },
        ],
      },
    ],
  }),
  contentHtml: `<h1>Follow Pinnacle moves. Get alerts on Telegram.</h1>
<p class="pr-meta">SteamWatch is built by <a href="/about">Neil Macdonald (Neil Mac)</a>, who runs <a href="https://www.sharpsidesoccer.com/">Sharp Side Soccer</a> with Will White and also builds <a href="https://amiup.io/">Am I Up</a> and <a href="https://www.xgtables.io/">xGTables</a>.</p>
<p class="pr-lead">SteamWatch records Pinnacle football odds roughly every 15 minutes across Europe's major leagues, flags the significant pre-kickoff moves, and keeps a public record of how those moves performed.</p>
<h2>What is on the site</h2>
<ul>
  <li><a href="/">Biggest movers</a>: the largest 1X2, Asian handicap and totals moves over the last 48 hours, with every tracked match's price history one click away.</li>
  <li><a href="/steam-results">Steam Results</a>: every Pro steam alert tracked through to a result, with win rates and profit/loss.</li>
  <li><a href="/drifters">Drifters</a>: the moves going the other way, with the same accounting.</li>
  <li><a href="/closing-lines">Closing Lines</a>: the Pinnacle close on 1X2, Asian handicap and totals for every finished match, by matchweek.</li>
  <li><a href="/team-pnl">Team P/L</a> and <a href="/longshot-bias">Longshot Bias</a>: what blindly backing or fading teams, favourites, underdogs and draws at closing prices would have returned since 2021/22.</li>
</ul>
<h2>Leagues covered</h2>
<p>Premier League, EFL Championship, La Liga, Bundesliga, Serie A, Ligue 1, Champions League, Europa League, Conference League and the UEFA Nations League.</p>
<h2>Pro Telegram alerts</h2>
<p>Selected moves from SteamWatch’s proprietary, custom-built alert system go to SteamWatch Pro members on <a href="/pro">Telegram</a>. From 1 December 2026, alerts track the best observed comparison price when sent, with Pinnacle as fallback. Earlier alerts retain Pinnacle prices and 1u stakes. New alerts use recorded stakes of 1u or 2u; P/L uses the stake recorded for each alert. P/L is before commission, and the record is public on this page and on <a href="/steam-results">Steam Results</a>. Our proprietary filters select pre-kickoff market moves for delivery to Telegram. <a href="/blog/what-are-steam-moves-in-football-betting">What is a steam move?</a></p><!--HOMEPAGE:MARKETS-->${sharpSideCards.homepage}${xgTablesCard}`,
}));

// ---------------------------------------------------------------------------
// 404 page (noindex), bare app shell for internal/redirect routes (noindex),
// the backend shell for server-rendered match pages, and the route manifest.
// ---------------------------------------------------------------------------
writeFileSync(resolve(DIST, '404.html'), renderPage({
  head: headTags({ title: 'Page not found | SteamWatch', description: 'That page does not exist on SteamWatch.', robots: 'noindex, nofollow' }),
  contentHtml: `<h1>Page not found</h1><p>There is nothing at this address. Try the <a href="/">live odds overview</a>, <a href="/steam-results">Steam Results</a> or the <a href="/blog">blog</a>.</p>`,
}), 'utf-8');
writeFileSync(resolve(DIST, 'app.html'), renderPage({
  head: headTags({ title: 'SteamWatch', description: 'SteamWatch', robots: 'noindex' }),
  contentHtml: '',
}), 'utf-8');
writeFileSync(resolve(DIST, '_shell.html'), renderPage({ head: '<!--PRERENDER:HEAD-->', contentHtml: '<!--PRERENDER:CONTENT-->' }), 'utf-8');
writeFileSync(resolve(DIST, 'routes.json'), JSON.stringify(ROUTES, null, 2), 'utf-8');
writeFileSync(resolve(DIST, 'build-info.json'), JSON.stringify({ built_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') }), 'utf-8');
console.log('Wrote 404.html, app.html, _shell.html, routes.json, build-info.json');
