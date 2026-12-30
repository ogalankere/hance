export const STATUSES = ['new', 'in_progress', 'qa', 'review', 'done'] as const;
export const STATUS_LABEL: Record<string, string> = {
  new: 'New', in_progress: 'In progress', qa: 'In QA', review: 'Ready for review', done: 'Done',
};
/** Clients never see our internal QA step: to them it is still "In progress". */
export const labelFor = (role: string, status: string) =>
  role === 'client' && status === 'qa' ? STATUS_LABEL.in_progress : STATUS_LABEL[status] ?? status;
export const KINDS: Record<string, string> = {
  static_ad: 'Static ad', video_ad: 'Video ad', landing_page: 'Landing page', email: 'Email', brand: 'Brand', other: 'Other',
};
export const fmtDate = (d?: string | null) =>
  d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
export const safeNext = (n?: string | null, fallback = '/dashboard') =>
  n && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\') ? n : fallback;
