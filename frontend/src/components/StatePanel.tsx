interface StatePanelProps {
  tone: 'loading' | 'empty' | 'error';
  title: string;
  message: string;
  action?: React.ReactNode;
}

const tones = {
  loading: { role: 'status', icon: '◍' },
  empty: { role: 'status', icon: '✶' },
  error: { role: 'alert', icon: '!' },
} as const;

export function StatePanel({ tone, title, message, action }: StatePanelProps) {
  const { role, icon } = tones[tone];

  return (
    <div
      role={role}
      className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-cream/15 bg-ink-900/70 px-6 py-10 text-center"
    >
      <span
        aria-hidden="true"
        className={`grid h-10 w-10 place-items-center rounded-full text-lg ${
          tone === 'error' ? 'bg-danger/15 text-danger' : 'bg-amber-brand/15 text-amber-brand'
        }`}
      >
        {icon}
      </span>
      <h3 className="font-display text-xl text-cream">{title}</h3>
      <p className="text-sm text-mist">{message}</p>
      {action}
    </div>
  );
}
