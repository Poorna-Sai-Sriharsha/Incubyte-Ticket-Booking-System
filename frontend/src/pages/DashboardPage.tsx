import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { eventsApi } from '../api/endpoints';
import type { EventFilters as Filters, EventItem } from '../api/types';
import { HttpError } from '../api/client';
import { StatePanel } from '../components/StatePanel';
import { BookDialog } from '../features/events/BookDialog';
import { EventCard } from '../features/events/EventCard';
import { EventFilters, emptyFilters } from '../features/events/EventFilters';

const readFilters = (params: URLSearchParams): Filters => ({
  name: params.get('name') ?? '',
  venue: params.get('venue') ?? '',
  category: (params.get('category') ?? '') as Filters['category'],
  dateFrom: params.get('dateFrom') ?? '',
  dateTo: params.get('dateTo') ?? '',
  minPrice: params.get('minPrice') ?? '',
  maxPrice: params.get('maxPrice') ?? '',
});

const isFiltering = (filters: Filters): boolean =>
  Object.values(filters).some((value) => value !== '');

export function DashboardPage() {
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<EventItem | null>(null);

  const filters = useMemo(() => readFilters(params), [params]);

  const query = useQuery({
    queryKey: ['events', filters],
    queryFn: () => (isFiltering(filters) ? eventsApi.search(filters) : eventsApi.list()),
  });

  const applyFilters = useCallback(
    (next: Filters) => {
      const updated = new URLSearchParams();
      for (const [key, value] of Object.entries(next) as [keyof Filters, string][]) {
        if (value !== '') updated.set(key, value);
      }
      setParams(updated, { replace: true });
    },
    [setParams],
  );

  const events = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl text-cream sm:text-4xl">Tonight at the box office</h1>
        <p className="text-sm text-mist">
          Upcoming events, soonest first. Prices are in rupees.
        </p>
      </header>

      <EventFilters initial={readFilters(params)} onApply={applyFilters} />

      {query.isPending ? (
        <StatePanel
          tone="loading"
          title="Loading events"
          message="Fetching the latest shows and seats."
        />
      ) : query.isError ? (
        <StatePanel
          tone="error"
          title="Events could not load"
          message={
            query.error instanceof HttpError
              ? query.error.message
              : 'Check your connection and try again.'
          }
        />
      ) : events.length === 0 ? (
        <StatePanel
          tone="empty"
          title={isFiltering(filters) ? 'No events match those filters' : 'No upcoming events yet'}
          message={
            isFiltering(filters)
              ? 'Try a wider date or price range.'
              : 'New shows appear here as soon as an admin adds them.'
          }
        />
      ) : (
        <>
          <p className="text-xs uppercase tracking-widest text-mist" aria-live="polite">
            {total} event{total === 1 ? '' : 's'}
          </p>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {events.map((event) => (
              <li key={event.id}>
                <EventCard event={event} onBook={setSelected} />
              </li>
            ))}
          </ul>
        </>
      )}

      {selected ? (
        <BookDialog key={selected.id} event={selected} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}

export { emptyFilters };
