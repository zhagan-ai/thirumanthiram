import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-5 py-12 text-center">
      <section className="tm-folio-stage tm-folio-corners flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl px-7 py-10">
        <span
          className="font-mono text-xs font-medium uppercase tracking-widest"
          style={{ color: 'var(--accent-primary)' }}
        >
          404 · Not Found
        </span>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          இந்தப் பக்கம் கிடைக்கவில்லை
        </h1>
        <p
          className="max-w-sm text-sm leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          The requested page does not exist in this static Thirumanthiram
          reading instrument. Return to Song #1 to continue reading.
        </p>
        <Link
          href="/"
          className="mt-1 inline-flex min-h-10 items-center justify-center rounded-full border px-5 py-2 text-sm font-medium transition-opacity hover:opacity-85"
          style={{
            borderColor: 'var(--accent-primary)',
            backgroundColor:
              'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
            color: 'var(--accent-primary)',
          }}
        >
          பாடல் ௧ · #1 செல்லவும்
        </Link>
      </section>
    </main>
  );
}
