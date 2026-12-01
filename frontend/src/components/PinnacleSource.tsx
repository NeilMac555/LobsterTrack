/** Source attribution only; this does not imply a sponsorship or endorsement. */
export default function PinnacleSource({ label = 'Odds source' }: { label?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap" title="Pinnacle odds supplied through The Odds API">
      <span className="text-[11px] font-medium text-slate-400">{label}</span>
      <img src="/brands/pinnacle.png" alt="Pinnacle" width={98} height={40} className="block h-10 w-[98px] object-contain" decoding="async" />
    </span>
  );
}
