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
          Anonymous doesn't mean unmoderated. Here's exactly what's actually running behind the scenes —
          not vague promises, the real mechanics.
        </p>

        <div className="mt-8 grid gap-3">
          <Item title="You're anonymous, we're not blind">
            No email, name, or phone number is ever collected. But every account is still tied to a
            device fingerprint, so a ban actually sticks — clearing cookies or site data doesn't let a
            banned person straight back in.
          </Item>
          <Item title="A real moderation team, not just automation">
            Reports go to a moderation team and the site's developer, who can act on them — remove a
            message, issue a strike, or ban an account. Rule-breaking earns strikes; three strikes is an
            automatic ban. Bans apply to the account, the device, and the IP, together.
          </Item>
          <Item title="Bans aren't a black box">
            If you're banned, you can write an appeal right from the ban screen and see every reply the
            moderation team sends back — not just the latest one. Appeals are reviewed by a real person.
          </Item>
          <Item title="Age-aware friending">
            Direct messages only unlock after a mutual friend request, and adults and minors can't friend
            each other across that line. Your exact age is never shown to other users — only to
            moderators, for safety purposes.
          </Item>
          <Item title="Rate limits that actually run on the server">
            Message and GIF limits aren't just a client-side suggestion — they're enforced in the
            database itself, so they can't be bypassed by a modified app.
          </Item>
          <Item title="Your diary is actually private">
            The private journal isn't just hidden in the interface — there's no database rule that lets
            anyone read it, including moderators or the developer. Only you can ever open your own pages.
          </Item>
          <Item title="Normal accounts can't grant themselves power">
            Moderator and developer access can only ever be granted deliberately, from the back end —
            there's no client-side path, bug, or setting that lets a regular account promote itself.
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
