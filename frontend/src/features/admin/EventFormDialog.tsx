import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../../api/client';
import { eventsApi } from '../../api/endpoints';
import type { Category, EventInput, EventItem } from '../../api/types';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SelectField, TextField } from '../../components/Field';
import { useToast } from '../../components/Toaster';
import { toLocalInputValue } from '../../lib/format';

interface EventFormDialogProps {
  event: EventItem | null;
  onClose: () => void;
}

interface FormState {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: string;
  seatsAvailable: string;
}

const emptyForm: FormState = {
  code: '',
  name: '',
  venue: '',
  category: 'concert',
  startsAt: '',
  ticketPrice: '',
  seatsAvailable: '',
};

const toForm = (event: EventItem): FormState => ({
  code: event.code,
  name: event.name,
  venue: event.venue,
  category: event.category,
  startsAt: toLocalInputValue(event.startsAt),
  ticketPrice: String(event.ticketPrice),
  seatsAvailable: String(event.seatsAvailable),
});

/** Mounted only while open, so the form state starts from the given event. */
export function EventFormDialog({ event, onClose }: EventFormDialogProps) {
  const [form, setForm] = useState<FormState>(() => (event ? toForm(event) : emptyForm));
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const notify = useToast();

  const save = useMutation({
    mutationFn: (input: { id?: string; body: EventInput }) =>
      input.id ? eventsApi.update(input.id, input.body) : eventsApi.create(input.body),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      notify(event ? `${saved.name} updated` : `${saved.name} added`);
      onClose();
    },
    onError: (caught) => {
      setError(caught instanceof HttpError ? caught.message : 'The event could not be saved');
    },
  });

  const update = (key: keyof FormState, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <Dialog
      open
      title={event ? `Edit ${event.name}` : 'Add an event'}
      description={
        event
          ? 'Seats change only through bookings, cancellations and add-seats.'
          : 'New events open for booking as soon as they are saved.'
      }
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          setError(null);
          save.mutate({
            id: event?.id,
            body: {
              code: form.code,
              name: form.name,
              venue: form.venue,
              category: form.category,
              startsAt: new Date(form.startsAt).toISOString(),
              ticketPrice: Number(form.ticketPrice),
              ...(event ? {} : { seatsAvailable: Number(form.seatsAvailable || 0) }),
            },
          });
        }}
      >
        <TextField
          label="Event code"
          value={form.code}
          onChange={(changeEvent) => update('code', changeEvent.target.value.toUpperCase())}
          hint="Letters, digits and hyphens. Saved in uppercase."
          required
        />
        <TextField
          label="Name"
          value={form.name}
          onChange={(changeEvent) => update('name', changeEvent.target.value)}
          required
        />
        <TextField
          label="Venue"
          value={form.venue}
          onChange={(changeEvent) => update('venue', changeEvent.target.value)}
          required
        />
        <SelectField
          label="Category"
          value={form.category}
          onChange={(changeEvent) => update('category', changeEvent.target.value)}
        >
          <option value="concert">Concert</option>
          <option value="conference">Conference</option>
          <option value="sports">Sports</option>
          <option value="theatre">Theatre</option>
        </SelectField>
        <TextField
          label="Starts at"
          type="datetime-local"
          value={form.startsAt}
          onChange={(changeEvent) => update('startsAt', changeEvent.target.value)}
          required
        />
        <TextField
          label="Ticket price (₹)"
          type="number"
          min={0}
          step="0.01"
          value={form.ticketPrice}
          onChange={(changeEvent) => update('ticketPrice', changeEvent.target.value)}
          required
        />
        {event ? null : (
          <TextField
            label="Seats available"
            type="number"
            min={0}
            step={1}
            value={form.seatsAvailable}
            onChange={(changeEvent) => update('seatsAvailable', changeEvent.target.value)}
            required
          />
        )}

        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}

        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : event ? 'Save changes' : 'Add event'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
