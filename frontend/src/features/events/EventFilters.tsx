import { useEffect, useState } from 'react';
import type { Category, EventFilters as Filters } from '../../api/types';
import { Button } from '../../components/Button';
import { inputClasses } from '../../components/Field';

const categories: { value: Category | ''; label: string }[] = [
  { value: '', label: 'All categories' },
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'sports', label: 'Sports' },
  { value: 'theatre', label: 'Theatre' },
];

export const emptyFilters: Filters = {
  name: '',
  venue: '',
  category: '',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
};

interface EventFiltersProps {
  initial: Filters;
  onApply: (filters: Filters) => void;
}

const labelClass = 'text-xs font-semibold uppercase tracking-wide text-mist';

/** Filters stay in the URL. Typing is debounced so the API is not hit per keystroke. */
export function EventFilters({ initial, onApply }: EventFiltersProps) {
  const [filters, setFilters] = useState<Filters>(initial);

  // The URL is the source of truth, so a navigation that drops the query (the
  // Events link, Back) also resets the form fields. Adjusting state during render
  // is the documented pattern for this and avoids an extra effect.
  const initialKey = JSON.stringify(initial);
  const [syncedKey, setSyncedKey] = useState(initialKey);
  if (syncedKey !== initialKey) {
    setSyncedKey(initialKey);
    setFilters(initial);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => onApply(filters), 350);
    return () => window.clearTimeout(timer);
  }, [filters, onApply]);

  const update = (key: keyof Filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  return (
    <form
      aria-label="Search events"
      className="grid grid-cols-1 gap-3 rounded-2xl border border-cream/12 bg-ink-900/60 p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(filters);
      }}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-name" className={labelClass}>
          Name
        </label>
        <input
          id="filter-name"
          className={inputClasses}
          value={filters.name}
          onChange={(event) => update('name', event.target.value)}
          placeholder="Indie night"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="filter-venue" className={labelClass}>
          Venue
        </label>
        <input
          id="filter-venue"
          className={inputClasses}
          value={filters.venue}
          onChange={(event) => update('venue', event.target.value)}
          placeholder="Phoenix Arena"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="filter-category" className={labelClass}>
          Category
        </label>
        <select
          id="filter-category"
          className={inputClasses}
          value={filters.category}
          onChange={(event) => update('category', event.target.value)}
        >
          {categories.map((category) => (
            <option key={category.value || 'all'} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="filter-from" className={labelClass}>
            From
          </label>
          <input
            id="filter-from"
            type="date"
            className={inputClasses}
            value={filters.dateFrom}
            onChange={(event) => update('dateFrom', event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="filter-to" className={labelClass}>
            To
          </label>
          <input
            id="filter-to"
            type="date"
            className={inputClasses}
            value={filters.dateTo}
            onChange={(event) => update('dateTo', event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="filter-min" className={labelClass}>
          Min price
        </label>
        <input
          id="filter-min"
          type="number"
          min={0}
          className={inputClasses}
          value={filters.minPrice}
          onChange={(event) => update('minPrice', event.target.value)}
          placeholder="0"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="filter-max" className={labelClass}>
          Max price
        </label>
        <input
          id="filter-max"
          type="number"
          min={0}
          className={inputClasses}
          value={filters.maxPrice}
          onChange={(event) => update('maxPrice', event.target.value)}
          placeholder="5000"
        />
      </div>

      <div className="flex items-end">
        <Button
          variant="ghost"
          onClick={() => {
            setFilters(emptyFilters);
            onApply(emptyFilters);
          }}
        >
          Clear filters
        </Button>
      </div>
    </form>
  );
}
