import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/safety")({ component: SafetyPage });

function Item({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <h3 className="font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 text-sm sm:text-base text-muted-foreground leading-relaxed">{children}</p>
    </div>
  );
}

function SafetyPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Back</Link>

        <h1 className="mt-6 text-3xl sm:text-4xl font-semibold text-foreground">How we keep this safe</h1>
        <p className="mt-2 text-sm sm:text-base text-muted-foreground">
          A few simple things that help keep Sidethoughts a good place to be.
        </p>

        <div className="mt-8 grid gap-3">
          <Item title="Anonymous by default">
            You don't need an email, name, or phone number to take part.
          </Item>
          <Item title="Looked after by real people">
            A moderation team reviews reports and keeps the community friendly.
          </Item>
          <Item title="Fair appeals">
            If you think a decision was a mistake, you can ask for it to be reviewed.
          </Item>
          <Item title="Your journal is yours">
            Diary entries are private. No one else can read them.
          </Item>
          <Item title="Age-aware protections">
            There are extra safeguards in place to help keep younger members safe.
          </Item>
        </div>

        <div className="mt-10">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Go back in
          </Link>
        </div>
      </div>
    </div>
  );
}
