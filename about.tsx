import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({ component: AboutPage });

function AboutPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Back to Sidethoughts</Link>

        <h1 className="mt-6 text-3xl sm:text-4xl font-semibold text-foreground">About Sidethoughts</h1>
        <p className="mt-2 text-sm text-muted-foreground">A little about what Sidethoughts is for.</p>

        <div className="mt-8 space-y-4 text-base sm:text-lg leading-relaxed text-foreground">
          <p>
            Sidethoughts is a place to talk without having to be anyone in particular. Chat, share
            what's on your mind, play a game, or write in a private journal — with no profile to
            build and no audience to perform for.
          </p>
          <p>
            Some days you want company, and some days you just want somewhere to put your thoughts.
            Use whichever part suits you, and leave whenever you like.
          </p>
          <p>
            It's a friendly, moderated space, though not a replacement for professional help. If you
            ever need real support, helpline details are always available in Settings.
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
