import { redirect } from 'next/navigation';
import Chip from '@/components/Chip';
import PlanPicker from '@/components/PlanPicker';
import { requireViewer, isPaid } from '@/lib/session';
import { getPrices } from '@/lib/stripe';
import { fmtDate } from '@/lib/status';

export default async function Billing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const v = await requireViewer();
  if (v.role !== 'client' || !v.client) redirect('/dashboard');
  const { error } = await searchParams;
  const paid = isPaid(v.client);
  const [{ data: invoices }, prices] = await Promise.all([
    v.sb.from('invoices').select('id,amount_paid,amount_due,currency,status,hosted_invoice_url,created_at').order('created_at', { ascending: false }).limit(24),
    paid ? Promise.resolve(null) : getPrices(),
  ]);
  const money = (n: number, c: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: c }).format(n / 100);
  return (
    <>
      <h1>Billing</h1><div className="mut" style={{ marginBottom: 18 }}>Payments are handled by Stripe. We never see or store your card.</div>
      {error && <p className="err">{error}</p>}
      <div className="set">
        <h3>Subscription</h3>
        <div className="sr"><span>Plan</span><b style={{ textTransform: 'capitalize' }}>{v.client.plan}</b></div>
        <div className="sr"><span>Status</span><Chip k={v.client.subscription_status ?? 'none'}>{v.client.subscription_status ?? 'No subscription'}</Chip></div>
        {paid && <div className="sr"><span>Renews</span><span>{fmtDate(v.client.current_period_end)}</span></div>}
        {v.client.stripe_customer_id && (
          <div className="sr"><span>Update card, switch plan, cancel</span>
            <form action="/api/stripe/portal" method="post"><button className="btn p">Manage billing</button></form></div>
        )}
      </div>
      {!paid && prices && (<><h2>Choose a plan</h2><PlanPicker prices={prices} current={v.client.plan} /></>)}
      <h2>Invoices</h2>
      <div className="list">
        {(invoices ?? []).length === 0 && <div className="empty">No invoices yet.</div>}
        {(invoices ?? []).map((i: any) => (
          <div key={i.id} className="row" style={{ cursor: 'default' }}>
            <span>{fmtDate(i.created_at)}</span>
            <span>{money(i.status === 'paid' ? i.amount_paid : i.amount_due, i.currency)} <Chip k={i.status === 'paid' ? 'paid' : 'open'}>{i.status}</Chip>
              {i.hosted_invoice_url && <> <a href={i.hosted_invoice_url} target="_blank" rel="noopener noreferrer" className="mut">View</a></>}</span>
          </div>
        ))}
      </div>
    </>
  );
}
