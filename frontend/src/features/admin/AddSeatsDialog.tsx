import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../../api/client';
import { eventsApi } from '../../api/endpoints';
import type { EventItem } from '../../api/types';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/Field';
import { useToast } from '../../components/Toaster';

export function AddSeatsDialog({ event, onClose }: { event: EventItem; onClose: () => void }) {
  const [seats, setSeats] = useState('10');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const notify = useToast();

  const addSeats = useMutation({
    mutationFn: (input: { id: string; seats: number }) => eventsApi.addSeats(input.id, input.seats),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      notify(`${updated.name} now has ${updated.seatsAvailable} seats`);
      onClose();
    },
    onError: (caught) => {
      setError(caught instanceof HttpError ? caught.message : 'Seats could not be added');
    },
  });

  return (
    <Dialog
      open
      title={`Add seats to ${event.name}`}
      description={`${event.seatsAvailable} seats are available now.`}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          setError(null);
          addSeats.mutate({ id: event.id, seats: Number(seats) });
        }}
      >
        <TextField
          label="Seats to add"
          type="number"
          min={1}
          step={1}
          value={seats}
          onChange={(changeEvent) => setSeats(changeEvent.target.value)}
          required
        />
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={addSeats.isPending}>
            {addSeats.isPending ? 'Adding…' : 'Add seats'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
