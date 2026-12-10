import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { adminUser, cancellableBooking, normalUser, pastBooking, upcomingEvent } from './fixtures';

export const handlers = [
  http.post('/api/auth/login', async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    if (body.password === 'wrong-password') {
      return HttpResponse.json(
        {
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Email or password is incorrect',
            details: [],
          },
        },
        { status: 401 },
      );
    }
    return HttpResponse.json({
      data: { token: 'test-token', user: body.email.startsWith('admin') ? adminUser : normalUser },
    });
  }),

  http.post('/api/auth/register', () =>
    HttpResponse.json({ data: normalUser }, { status: 201 }),
  ),

  http.get('/api/events', () =>
    HttpResponse.json({ data: [upcomingEvent], meta: { total: 1 } }),
  ),

  http.post('/api/events', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(
      { data: { ...upcomingEvent, ...body, id: '64b7f0f0f0f0f0f0f0f0f0f40' } },
      { status: 201 },
    );
  }),

  http.put('/api/events/:id', async ({ params, request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      data: { ...upcomingEvent, ...body, id: String(params.id) },
    });
  }),

  http.delete('/api/events/:id', () => new HttpResponse(null, { status: 204 })),

  http.post('/api/events/:id/add-seats', async ({ params, request }) => {
    const body = (await request.json()) as { seats: number };
    return HttpResponse.json({
      data: {
        ...upcomingEvent,
        id: String(params.id),
        seatsAvailable: upcomingEvent.seatsAvailable + body.seats,
      },
    });
  }),

  http.get('/api/events/search', () =>
    HttpResponse.json({ data: [], meta: { total: 0 } }),
  ),

  http.get('/api/bookings/me', () =>
    HttpResponse.json({ data: [cancellableBooking, pastBooking], meta: { total: 2 } }),
  ),

  http.post('/api/events/:id/book', async ({ params, request }) => {
    const body = (await request.json()) as { tickets: number };
    return HttpResponse.json(
      {
        data: {
          ...cancellableBooking,
          id: '64b7f0f0f0f0f0f0f0f0f0f30',
          event: { ...cancellableBooking.event, id: String(params.id) },
          tickets: body.tickets,
          totalPrice: body.tickets * upcomingEvent.ticketPrice,
        },
      },
      { status: 201 },
    );
  }),

  http.post('/api/bookings/:id/cancel', ({ params }) =>
    HttpResponse.json({
      data: {
        ...cancellableBooking,
        id: String(params.id),
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
        canCancel: false,
      },
    }),
  ),
];

export const server = setupServer(...handlers);
