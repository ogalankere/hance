import { PLANS, type PlanKey } from '@/lib/plans';

/** Each plan is a plain form that POSTs to our checkout route, which redirects to Stripe's hosted payment page. */
export default function PlanPicker({ prices, current }: { prices: Record<PlanKey, string>; current?: string }) {
  return (
    <div className="plans">
      {(Object.keys(PLANS) as PlanKey[]).map((k) => (
        <form key={k} method="post" action="/api/stripe/checkout" className="pl spread" style={{ cursor: 'default' }}>
          <input type="hidden" name="plan" value={k} />
          <span><b>{PLANS[k].label}</b> <span className="mut">{prices[k]}</span><div className="mut">{PLANS[k].blurb}</div></span>
          <button className="btn p" disabled={prices[k] === '—'}>{current === k ? 'Resubscribe' : 'Choose'}</button>
        </form>
      ))}
    </div>
  );
}
