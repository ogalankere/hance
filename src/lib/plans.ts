// Plan names are shown to clients; real prices are read live from Stripe so there is a single source of truth.
// TODO(you): decide final plan names/descriptions, then create one recurring Price per plan in Stripe.
export const PLANS = {
  starter: { label: 'Starter', blurb: 'A steady stream of ad creatives for brands finding their winners.', env: 'STRIPE_PRICE_STARTER' },
  growth:  { label: 'Growth',  blurb: 'Creatives plus landing page work for brands scaling spend.',        env: 'STRIPE_PRICE_GROWTH'  },
  scale:   { label: 'Scale',   blurb: 'Priority turnaround and dedicated capacity.',                       env: 'STRIPE_PRICE_SCALE'   },
} as const;
export type PlanKey = keyof typeof PLANS;
export const isPlan = (v: unknown): v is PlanKey => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PLANS, v);
export const priceIdFor = (p: PlanKey) => process.env[PLANS[p].env];
export const planForPrice = (priceId?: string | null): PlanKey | null =>
  (Object.keys(PLANS) as PlanKey[]).find((k) => priceIdFor(k) && priceIdFor(k) === priceId) ?? null;
