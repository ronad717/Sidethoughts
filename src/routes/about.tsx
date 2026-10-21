import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({ component: AboutPage });

function AboutPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Back to Sidethoughts</Link>

        <h1 className="mt-6 text-3xl sm:text-4xl font-semibold text-foreground">About Sidethoughts</h1>
        <p className="mt-2 text-sm text-muted-foreground">Why this exists, in the founder's own words.</p>

        <div className="mt-8 space-y-4 text-base sm:text-lg leading-relaxed text-foreground">
          <p>
            Sidethoughts started as a place to just say the thing — no bio, no followers, no
            main character energy required. Sometimes that's venting, sometimes it's just chat
            about nothing, sometimes it's a game or a journal entry instead of words at all.
          </p>
          <p>
            No "good enough" reason needed for any of it. Stay anonymous, come and go as you
            want, and use whichever part of it actually fits your mood that day.
          </p>
          <p>
            It's not a replacement for real support when you actually need it — but it's a
            genuinely good place to hang out, vent, or kill some time with people who aren't
            going to ask who you are.
          </p>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Go to Sidethoughts
          </Link>
          <Link to="/safety" className="text-sm text-muted-foreground hover:text-foreground underline underline-offset-2">
            How we keep this safe →
          </Link>
        </div>
      </div>
    </div>
  );
}
