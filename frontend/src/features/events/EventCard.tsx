import type { EventItem } from '../../api/types';
import { Button } from '../../components/Button';
import { formatDay, formatTime, formatRupees, hasStarted } from '../../lib/format';

interface EventCardProps {
  event: EventItem;
  onBook: (event: EventItem) => void;
}

const categoryStyles: Record<EventItem['category'], string> = {
  concert: 'bg-amber-brand/15 text-amber-soft',
  conference: 'bg-[#8fb8ff]/15 text-[#b7d1ff]',
  sports: 'bg-success/15 text-success',
  theatre: 'bg-[#f0a3ff]/15 text-[#f3c8ff]',
};

export function EventCard({ event, onBook }: EventCardProps) {
  const started = hasStarted(event.startsAt);
  const soldOut = event.seatsAvailable === 0;
  const blocked = started || soldOut;

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-cream/12 bg-ink-900/80 shadow-xl shadow-ink-950/40 transition-transform hover:-translate-y-0.5">
      <div className="flex items-start gap-4 p-5">
        <div
          className="flex min-w-16 flex-col items-center rounded-xl bg-ink-800 px-3 py-2 text-center"
          aria-hidden="true"
        >
          <span className="font-display text-2xl leading-none text-amber-soft">
            {new Date(event.startsAt).getDate()}
          </span>
          <span className="mt-1 text-[11px] uppercase tracking-widest text-mist">
            {formatDay(event.startsAt).split(' ')[2] ?? ''}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${categoryStyles[event.category]}`}
            >
              {event.category}
            </span>
            <span className="text-[11px] font-mono text-mist">{event.code}</span>
          </div>
          <h3 className="mt-1 truncate font-display text-xl text-cream">{event.name}</h3>
          <p className="text-sm text-mist">
            {event.venue} · {formatDay(event.startsAt)} at {formatTime(event.startsAt)}
          </p>
        </div>
      </div>

      <div className="perforation mx-5" />

      <div className="flex items-center justify-between gap-3 p-5 pt-4">
        <div>
          <p className="font-display text-lg text-cream">{formatRupees(event.ticketPrice)}</p>
          <p
            className={`text-xs ${soldOut ? 'text-danger' : 'text-mist'}`}
          >
            {soldOut ? 'Sold out' : `${event.seatsAvailable} seats left`}
          </p>
        </div>

        <div className="text-right">
          <Button onClick={() => onBook(event)} disabled={blocked} aria-disabled={blocked}>
            {started ? 'Started' : soldOut ? 'Sold out' : 'Book tickets'}
          </Button>
          {blocked ? (
            <p className="mt-1 text-[11px] text-mist">
              {started ? 'Booking has closed' : 'No seats remain'}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
