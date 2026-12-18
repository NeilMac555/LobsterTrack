import { Helmet } from 'react-helmet-async';
import guides from '../content/alert-guides.json';

export default function AlertGuidePage({ guide }: { guide: 'comparison' | 'alerts' }) {
  const { title, description, path, html } = guides[guide];
  const url = 'https://www.steamwatch.io/' + path;
  return <article className="mx-auto max-w-4xl px-4 py-10 sm:py-16">
    <Helmet><title>{title}</title><meta name="description" content={description} />
      <link rel="canonical" href={url} /><meta property="og:title" content={title} />
      <meta property="og:description" content={description} /><meta property="og:url" content={url} /></Helmet>
    <p className="text-xs font-mono uppercase tracking-widest text-cyan-300">SteamWatch / {guide === 'comparison' ? 'Comparison' : 'Pro alerts'}</p>
    <h1 className="mt-4 mb-7 text-3xl sm:text-5xl font-bold tracking-tight text-white">{title.split(' | ')[0]}</h1>
    <div className="space-y-5 leading-7 text-slate-300 [&_a]:text-cyan-300 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_table]:w-full [&_table]:table-fixed [&_table]:text-xs sm:[&_table]:text-base [&_table]:[overflow-wrap:anywhere] [&_caption]:text-left [&_caption]:py-3 [&_th]:text-left [&_th]:text-white [&_th]:bg-slate-800 [&_th]:p-2 [&_th:first-child]:w-1/5 [&_td]:p-2 sm:[&_td]:p-4 [&_td]:align-top [&_tr]:border-b [&_tr]:border-slate-700 [&_figure]:rounded-xl [&_figure]:bg-slate-800 [&_figure]:p-5 [&_figcaption]:text-sm [&_strong]:block [&_strong]:my-4 [&_strong]:text-cyan-300 [&_strong]:font-mono [&_strong]:text-xl" dangerouslySetInnerHTML={{__html: html}} />
  </article>;
}
