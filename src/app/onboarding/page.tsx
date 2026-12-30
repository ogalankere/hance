import { redirect } from 'next/navigation';
import OnboardingWizard from '@/components/OnboardingWizard';
import PlanPicker from '@/components/PlanPicker';
import { requireViewer, isPaid } from '@/lib/session';
import { getPrices } from '@/lib/stripe';

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const v = await requireViewer();
  if (v.role !== 'client' || !v.client) redirect('/dashboard');
  if (v.client.onboarding_done) redirect('/dashboard');
  const { error } = await searchParams;
  const paid = isPaid(v.client);
  const prices = await getPrices();
  const step = paid ? 5 : Math.min(v.client.onboarding_step ?? 0, 4);
  return (
    <OnboardingWizard
      client={{ id: v.client.id, name: v.client.name, brand: v.client.brand, goals: v.client.goals }}
      startStep={step} paid={paid} error={error}
      planPicker={<PlanPicker prices={prices} current={v.client.plan} />}
    />
  );
}
