'use client';
import { useState, useTransition } from 'react';
import Logo from '@/components/Logo';
import Uploader from '@/components/Uploader';
import { saveOnboarding, finishOnboarding } from '@/app/actions';

const GOALS = ['More sales', 'Lower ad costs', 'Test more creative', 'Launch a product', 'Refresh our brand', 'Better landing pages'];

export default function OnboardingWizard({ client, startStep, paid, error, planPicker }:
  { client: { id: string; name: string; brand: any; goals: any }; startStep: number; paid: boolean; error?: string; planPicker: React.ReactNode }) {
  const [step, setStep] = useState(startStep);
  const [brand, setBrand] = useState({ company: client.name, website: '', voice: '', colors: '', ...(client.brand ?? {}) });
  const [picks, setPicks] = useState<string[]>(client.goals?.picks ?? []);
  const [notes, setNotes] = useState<string>(client.goals?.notes ?? '');
  const [pending, start] = useTransition();
  const LAST = 5;

  function go(n: number) {
    start(async () => { await saveOnboarding(n, brand, { picks, notes }); setStep(n); });
  }
  const toggle = (g: string) => setPicks((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]));

  return (
    <div className="onb"><div className="ob">
      <Logo size={32} />
      <div className="prog" style={{ marginTop: 28 }}>{Array.from({ length: LAST + 1 }, (_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
      {error && <p className="err">{error}</p>}

      {step === 0 && (<>
        <h1>Welcome, {client.name}</h1>
        <p className="mut" style={{ margin: '0 0 24px' }}>A few quick steps so your team can start on the right foot: your brand, your goals, then your plan. It takes about three minutes.</p>
        <button className="btn p" disabled={pending} onClick={() => go(1)}>Get started</button>
      </>)}

      {step === 1 && (<>
        <h1>Your brand</h1>
        <div className="fld"><label className="mut">Company name</label><input value={brand.company} maxLength={120} onChange={(e) => setBrand({ ...brand, company: e.target.value })} /></div>
        <div className="fld"><label className="mut">Website</label><input value={brand.website} maxLength={300} placeholder="https://" onChange={(e) => setBrand({ ...brand, website: e.target.value })} /></div>
        <div className="fld"><label className="mut">How would you describe your brand voice?</label><textarea value={brand.voice} maxLength={500} placeholder="Playful, premium, no-nonsense…" onChange={(e) => setBrand({ ...brand, voice: e.target.value })} /></div>
        <div className="fld"><label className="mut">Brand colors (hex codes or names)</label><input value={brand.colors} maxLength={200} onChange={(e) => setBrand({ ...brand, colors: e.target.value })} /></div>
        <div className="acts"><button className="btn" onClick={() => setStep(0)}>Back</button><button className="btn p" disabled={pending} onClick={() => go(2)}>Continue</button></div>
      </>)}

      {step === 2 && (<>
        <h1>Brand assets</h1>
        <p className="mut" style={{ marginBottom: 18 }}>Logos, fonts, product photos, past ads, brand guidelines. Anything helps. You can add more later.</p>
        <Uploader clientId={client.id} kind="brand" label="Upload files" />
        <div className="acts" style={{ marginTop: 24 }}><button className="btn" onClick={() => setStep(1)}>Back</button><button className="btn p" disabled={pending} onClick={() => go(3)}>Continue</button></div>
      </>)}

      {step === 3 && (<>
        <h1>What do you want to achieve?</h1>
        <div className="chips" style={{ marginBottom: 18 }}>{GOALS.map((g) => <button key={g} type="button" className={`ch${picks.includes(g) ? ' on' : ''}`} onClick={() => toggle(g)}>{g}</button>)}</div>
        <textarea value={notes} maxLength={1000} placeholder="Anything else we should know?" onChange={(e) => setNotes(e.target.value)} />
        <div className="acts" style={{ marginTop: 18 }}><button className="btn" onClick={() => setStep(2)}>Back</button><button className="btn p" disabled={pending} onClick={() => go(4)}>Continue</button></div>
      </>)}

      {step === 4 && (<>
        <h1>Choose your plan</h1>
        <p className="mut" style={{ marginBottom: 18 }}>You’ll pay on Stripe’s secure page. Cards, Apple Pay, Google Pay, bank debit and more, depending on what’s enabled. Cancel any time from Billing.</p>
        {planPicker}
        <div className="note">hance never sees or stores your payment details.</div>
        <button className="btn" onClick={() => setStep(3)}>Back</button>
      </>)}

      {step === LAST && (<>
        <h1>{paid ? 'You’re all set' : 'Confirming your payment…'}</h1>
        {paid ? (<>
          <p className="mut" style={{ margin: '0 0 24px' }}>Thanks, {client.name}. Your workspace is ready. Send your first request and we’ll get moving.</p>
          <form action={finishOnboarding}><button className="btn p">Open my workspace</button></form>
        </>) : (<>
          <p className="mut" style={{ margin: '0 0 24px' }}>If you just paid, this can take a few seconds. Bank payments can take longer to confirm.</p>
          <div className="acts"><a className="btn p" href="/onboarding">Refresh</a><button className="btn" onClick={() => setStep(4)}>Back to plans</button></div>
        </>)}
      </>)}
    </div></div>
  );
}
