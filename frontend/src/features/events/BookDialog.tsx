import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../../api/client';
import { eventsApi } from '../../api/endpoints';
import type { EventItem } from '../../api/types';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/Field';
import { useToast } from '../../components/Toaster';
import { formatRupees } from '../../lib/format';

interface BookDialogProps {
  event: EventItem;
  onClose: () => void;
}

/** Mounted once per event (keyed), so its state starts clean. */
export function BookDialog({ event, onClose }: BookDialogProps) {
  const [tickets, setTickets] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const notify = useToast();

  const mutation = useMutation({
    mutationFn: (input: { id: string; tickets: number }) =>
      eventsApi.book(input.id, input.tickets),
    onSuccess: async (booking) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['events'] }),
        queryClient.invalidateQueries({ queryKey: ['bookings'] }),
      ]);
      notify(`Booked ${booking.tickets} ticket${booking.tickets === 1 ? '' : 's'} — ${formatRupees(booking.totalPrice)}`);
      onClose();
    },
    onError: (caught) => {
      setError(caught instanceof HttpError ? caught.message : 'The booking failed. Try again.');
    },
  });

  const max = Math.max(event.seatsAvailable, 1);
  const total = tickets * event.ticketPrice;

  return (
    <Dialog
      open
      title={`Book ${event.name}`}
      description={`${event.venue} · up to ${event.seatsAvailable} seats`}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          setError(null);
          mutation.mutate({ id: event.id, tickets });
        }}
      >
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <TextField
              id="tickets"
              label="Number of tickets"
              type="number"
              min={1}
              max={max}
              step={1}
              value={tickets}
              onChange={(changeEvent) => {
                const next = Number(changeEvent.target.value);
                setTickets(Number.isFinite(next) ? Math.min(Math.max(Math.trunc(next), 1), max) : 1);
              }}
              hint="Whole numbers only"
              required
            />
          </div>
          <div className="flex gap-2 pb-6">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTickets((current) => Math.max(1, current - 1))}
              aria-label="Remove one ticket"
            >
              −
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTickets((current) => Math.min(max, current + 1))}
              aria-label="Add one ticket"
            >
              +
            </Button>
          </div>
        </div>

        <p className="flex items-baseline justify-between rounded-xl bg-ink-800 px-4 py-3">
          <span className="text-sm text-mist">Total</span>
          <span className="font-display text-2xl text-amber-soft" data-testid="booking-total">
            {formatRupees(total)}
          </span>
        </p>

        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Booking…' : 'Confirm booking'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
