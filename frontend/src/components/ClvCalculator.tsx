import { useEffect, useRef, useState } from 'react';

const examples = [
  ['Above close', '3.60', '3.38'],
  ['Below close', '3.20', '3.38'],
  ['Lazio +0.25', '2.05', '1.99'],
];

function decimal(text: string) {
  const clean = text.trim().replace(',', '.');
  const n = Number(clean);
  return /^\d{1,7}(\.\d{1,6})?$/.test(clean) && n > 1 ? n : null;
}

export function ClvCalculator() {
  const panel = useRef<HTMLDetailsElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState(examples[0].slice(1));
  const [example, setExample] = useState(0);
  useEffect(() => {
    function reveal() {
      if (location.hash === '#clv-calculator' && panel.current) {
        panel.current.open = true;
        panel.current.scrollIntoView();
      }
    }
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);
  const [taken, close] = values.map(decimal);
  const value = taken && close ? 100 * (taken - close) / close : null;
  const magnitude = Math.abs(value ?? 0);
  const scale = Math.max(10, Math.ceil(magnitude / 5) * 5);
  const offset = (value ?? 0) / scale * 50;
  const tone = !value ? 'text-slate-200' : value > 0 ? 'text-emerald-400' : 'text-red-400';
  const display = value === null ? '—' : (value > 0 ? '+' : value < 0 ? '−' : '') +
    (magnitude > 0 && magnitude < 0.005 ? '<0.01' : magnitude.toFixed(2)) + '%';
  const button = 'rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300';
  return <details id="clv-calculator" ref={panel} className="mb-4 scroll-mt-32 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 text-sm text-slate-300">
    <summary className="cursor-pointer p-4 font-semibold text-cyan-300 focus-visible:outline-2 focus-visible:-outline-offset-4">CLV calculator · Did you beat the close?</summary>
    <p className="px-4 pb-4">The close is the last price we recorded at Pinnacle before kick-off. Enter the decimal odds you took and the closing odds for exactly the same bet. Higher odds pay more if you win.</p>
    <div className="grid border-y border-slate-700 md:grid-cols-2">
      <div className="min-w-0 p-4 sm:p-6">
        <p className="mb-4 font-semibold text-white">{example < 0 ? 'Your price comparison' : 'Lazio v Roma · 13 Dec 2026 · ' + (example === 2 ? 'Lazio +0.25' : 'Lazio to win')}</p>
        <div className="grid grid-cols-2 gap-3">
          {['Your odds', 'Pinnacle close'].map((label, i) => <label key={label} className="text-xs font-semibold sm:text-sm">{label}
            <input ref={i === 0 ? first : undefined} value={values[i]} inputMode="decimal" autoComplete="off"
              aria-invalid={!!values[i] && decimal(values[i]) === null}
              onChange={e => { setExample(-1); setValues(values.map((v,j) => i === j ? e.target.value : v)); }}
              className="mt-2 block w-full rounded-lg border border-slate-600 bg-slate-900 p-3 font-mono text-xl text-white focus:outline-2 focus:outline-cyan-300" />
          </label>)}
        </div>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {examples.map(([name, a, b], i) => <button key={name} type="button" aria-pressed={example === i}
            className={button + (example === i ? ' border-cyan-500 bg-cyan-950 text-cyan-200' : ' border-slate-600 hover:text-white')}
            onClick={() => { setExample(i); setValues([a,b]); }}>{name}</button>)}
          <button type="button" className={button + ' border-transparent hover:text-white'} onClick={() => { setValues(['','']); setExample(-1); first.current?.focus(); }}>Clear</button>
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-center bg-slate-900/60 p-5 sm:p-7" aria-live="polite" aria-atomic="true">
        <p className="text-xs font-semibold uppercase tracking-wider">Closing line value (CLV)</p>
        <output className={'my-2 break-all font-mono text-4xl font-bold ' + tone}>{display}</output>
        <p className="font-semibold text-white">{value === null ? 'Enter two decimal prices above 1.00' : value > 0 ? 'You beat the close' : value < 0 ? 'You took a lower price' : 'You matched the close'}</p>
        {value !== null && <div aria-hidden="true" className={tone}>
          <div className="relative my-4 h-1.5 rounded bg-slate-700">
            <div className="absolute h-full rounded bg-current" style={{left: (50 + Math.min(0, offset)) + '%', width: Math.abs(offset) + '%'}} />
            <div className="absolute -top-1 left-1/2 h-3.5 w-px bg-slate-200"/>
            <div className="absolute -top-0.5 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-current" style={{left: (50 + offset) + '%'}}/>
          </div>
          <div className="flex justify-between font-mono text-xs text-slate-400"><span>−{scale}%</span><span>0%</span><span>+{scale}%</span></div>
        </div>}
      </div>
    </div>
    <div className="p-4 leading-relaxed">
      {example === 2 ? <p>Compare Lazio +0.25 with the same +0.25 handicap. Lazio +0.5 is a different bet.</p> :
      example >= 0 && <p><strong className="text-white">Imagine putting £10 on Lazio.</strong> Lazio won. At 3.60 you’d get £36 back, £2.20 more than the £33.80 at Pinnacle’s 3.38 close. At 3.20 you’d get £32 back. Both bets won, but only 3.60 beat the close. All returns include your stake.</p>}
      <p className="mt-2">CLV tells you how your price compared with the market. You can beat the close and still lose the bet. The percentage includes bookmaker margin and doesn’t predict your profit.</p>
      <details className="mt-3"><summary className="cursor-pointer font-semibold text-cyan-300">How is CLV calculated?</summary>
        <p className="mt-2">Raw CLV = (your odds ÷ closing odds − 1) × 100</p>
        {value !== null && <p className="break-words font-mono">({taken} ÷ {close} − 1) × 100 ≈ {display}</p>}
      </details>
    </div>
  </details>;
}
