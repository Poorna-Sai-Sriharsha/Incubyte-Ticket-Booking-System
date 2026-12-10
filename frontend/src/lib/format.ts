const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const dayDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
});

const dayOnly = new Intl.DateTimeFormat('en-GB', { day: '2-digit' });

const monthOnly = new Intl.DateTimeFormat('en-GB', { month: 'short' });

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export const formatRupees = (value: number): string => rupees.format(value);

export const formatDay = (iso: string): string => dayDate.format(new Date(iso));

export const formatDayNumber = (iso: string): string => dayOnly.format(new Date(iso));

export const formatMonth = (iso: string): string => monthOnly.format(new Date(iso));

export const formatTime = (iso: string): string => time.format(new Date(iso));

export const formatDateTime = (iso: string): string =>
  `${dayDate.format(new Date(iso))} · ${time.format(new Date(iso))}`;

export const hasStarted = (iso: string, now = new Date()): boolean =>
  new Date(iso).getTime() <= now.getTime();

/** datetime-local needs a local value without a timezone. */
export const toLocalInputValue = (iso: string): string => {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};
