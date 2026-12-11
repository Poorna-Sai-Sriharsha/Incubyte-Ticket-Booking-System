import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../api/client';
import { bookingsApi } from '../api/endpoints';
import type { Booking } from '../api/types';
import { Button } from '../components/Button';
import { StatePanel } from '../components/StatePanel';
import { useToast } from '../components/Toaster';
import { useAuth } from '../auth/AuthContext';
import { formatDateTime, formatRupees } from '../lib/format';

function BookingRow({
  booking,
  onCancel,
  cancelling,
}: {
  booking: Booking;
  onCancel: (booking: Booking) => void;
  cancelling: boolean;
}) {
  return (
    <li className="rounded-2xl border border-cream/12 bg-ink-900/80 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] text-mist">{booking.event.code}</p>
          <h2 className="font-display text-xl text-cream">{booking.event.name}</h2>
          <p className="text-sm text-mist">
            {booking.event.venue} · {formatDateTime(booking.event.startsAt)}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
            booking.status === 'confirmed'
              ? 'bg-success/15 text-success'
              : 'bg-cream/10 text-mist'
          }`}
        >
          {booking.status}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-mist">Tickets</dt>
          <dd className="text-cream">{booking.tickets}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-mist">Unit price</dt>
          <dd className="text-cream">{formatRupees(booking.unitPrice)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-mist">Total paid</dt>
          <dd className="text-cream">{formatRupees(booking.totalPrice)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wide text-mist">Booked</dt>
          <dd className="text-cream">{formatDateTime(booking.bookedAt)}</dd>
        </div>
      </dl>

      {booking.canCancel ? (
        <div className="mt-4 flex justify-end">
          <Button
            variant="danger"
            size="sm"
            onClick={() => onCancel(booking)}
            disabled={cancelling}
            aria-label={`Cancel booking for ${booking.event.name}`}
          >
            {cancelling ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const notify = useToast();
  const { user } = useAuth();
  // The user id isolates one account's cached list from another account's.
  const query = useQuery({ queryKey: ['bookings', user?.id], queryFn: bookingsApi.mine });

  const cancellingId = useMutation({
    mutationFn: (booking: Booking) => bookingsApi.cancel(booking.id),
    onSuccess: async (booking) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]);
      notify(`Booking cancelled — ${booking.tickets} seat(s) returned`);
    },
    onError: (error) => {
      notify(
        error instanceof HttpError ? error.message : 'The booking could not be cancelled',
        'error',
      );
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-3xl text-cream">My bookings</h1>
        <p className="text-sm text-mist">Cancel is offered only while an event has not started.</p>
      </header>

      {query.isPending ? (
        <StatePanel tone="loading" title="Loading bookings" message="Fetching your tickets." />
      ) : query.isError ? (
        <StatePanel
          tone="error"
          title="Bookings could not load"
          message={
            query.error instanceof HttpError ? query.error.message : 'Please try again shortly.'
          }
        />
      ) : query.data.data.length === 0 ? (
        <StatePanel
          tone="empty"
          title="No bookings yet"
          message="Pick an event from the dashboard to reserve your first seats."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {query.data.data.map((booking) => (
            <BookingRow
              key={booking.id}
              booking={booking}
              onCancel={(target) => cancellingId.mutate(target)}
              cancelling={cancellingId.isPending && cancellingId.variables?.id === booking.id}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
