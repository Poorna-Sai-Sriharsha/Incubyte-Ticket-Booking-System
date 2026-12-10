import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../api/client';
import { eventsApi } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { StatePanel } from '../components/StatePanel';
import { useToast } from '../components/Toaster';
import { AddSeatsDialog } from '../features/admin/AddSeatsDialog';
import { EventFormDialog } from '../features/admin/EventFormDialog';
import { formatDateTime, formatRupees } from '../lib/format';

export function AdminPage() {
  const queryClient = useQueryClient();
  const notify = useToast();
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [addingSeats, setAddingSeats] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState<EventItem | null>(null);

  const query = useQuery({ queryKey: ['events', 'admin'], queryFn: () => eventsApi.list() });

  const remove = useMutation({
    mutationFn: (event: EventItem) => eventsApi.remove(event.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      notify(`${deleting?.name ?? 'Event'} deleted`);
      setDeleting(null);
    },
    onError: (error) => {
      notify(
        error instanceof HttpError ? error.message : 'The event could not be deleted',
        'error',
      );
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-cream">Manage events</h1>
          <p className="text-sm text-mist">Create, edit, add seats and delete upcoming events.</p>
        </div>
        <Button onClick={() => setCreating(true)}>+ New event</Button>
      </header>

      {query.isPending ? (
        <StatePanel tone="loading" title="Loading events" message="Fetching your catalogue." />
      ) : query.isError ? (
        <StatePanel
          tone="error"
          title="Events could not load"
          message={
            query.error instanceof HttpError ? query.error.message : 'Please try again shortly.'
          }
        />
      ) : query.data.data.length === 0 ? (
        <StatePanel
          tone="empty"
          title="No events yet"
          message="Add the first event to open it for booking."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {query.data.data.map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cream/12 bg-ink-900/80 p-4"
            >
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-mist">{event.code}</p>
                <h2 className="truncate font-display text-lg text-cream">{event.name}</h2>
                <p className="text-xs text-mist">
                  {event.venue} · {formatDateTime(event.startsAt)} ·{' '}
                  {formatRupees(event.ticketPrice)} · {event.seatsAvailable} seats
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing(event)}>
                  Edit
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setAddingSeats(event)}>
                  Add seats
                </Button>
                <Button size="sm" variant="danger" onClick={() => setDeleting(event)}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {creating ? <EventFormDialog event={null} onClose={() => setCreating(false)} /> : null}
      {editing ? <EventFormDialog event={editing} onClose={() => setEditing(null)} /> : null}
      {addingSeats ? (
        <AddSeatsDialog event={addingSeats} onClose={() => setAddingSeats(null)} />
      ) : null}

      <Dialog
        open={deleting !== null}
        title="Delete this event?"
        description={`${deleting?.name ?? ''} will be removed. Events with confirmed bookings cannot be deleted.`}
        onClose={() => setDeleting(null)}
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            Keep event
          </Button>
          <Button
            variant="danger"
            onClick={() => deleting && remove.mutate(deleting)}
            disabled={remove.isPending}
          >
            {remove.isPending ? 'Deleting…' : 'Delete event'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
