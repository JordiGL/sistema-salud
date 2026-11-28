'use client';

import { useMemo } from 'react';
import type { HealthEvent, Metric } from '@/types/metrics';
import { MetricCard } from '@/components/ui/MetricCard';
import { EventCard } from '@/components/ui/EventCard';
import { isEventItem } from '@/lib/history-filter';
import { usePagedList } from '@/hooks/usePagedList';
import { ShowMoreButton } from './ShowMoreButton';

interface HistoryGridViewProps {
  data: (Metric | HealthEvent)[];
  isAdmin: boolean;
  onRefresh: () => void;
}

const itemTime = (item: Metric | HealthEvent) =>
  new Date(isEventItem(item) ? item.date || item.createdAt : item.createdAt).getTime();

/** Vista de tarjetas: mediciones y eventos, lo más reciente primero. */
export function HistoryGridView({ data, isAdmin, onRefresh }: HistoryGridViewProps) {
  const sorted = useMemo(() => [...data].sort((a, b) => itemTime(b) - itemTime(a)), [data]);
  const { visible, remaining, showMore } = usePagedList(sorted);

  return (
    <div className="bg-card rounded-md border border-border shadow-sm p-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
        {visible.map((item) =>
          isEventItem(item) ? (
            <EventCard key={item.id} event={item} isAdmin={isAdmin} onRefresh={onRefresh} />
          ) : (
            <MetricCard key={item.id} data={item} isAdmin={isAdmin} onRefresh={onRefresh} />
          ),
        )}
      </div>
      <ShowMoreButton remaining={remaining} onClick={showMore} />
    </div>
  );
}
