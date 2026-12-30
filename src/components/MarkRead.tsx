'use client';
import { useEffect } from 'react';
import { markRead } from '@/app/actions';

/** Marks the visible messages as read once the thread is open. */
export default function MarkRead({ ids }: { ids: string[] }) {
  const key = ids.join(',');
  useEffect(() => { if (ids.length) markRead(ids); }, [key]);
  return null;
}
