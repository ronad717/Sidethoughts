import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function AgeGate() {
  const { setAgeConfirmed, ageBlocked, setAgeBlocked, account, refresh } = useSession();
  const [under13, setUnder13] = useState(ageBlocked);
  const [busy, setBusy] = useState(false);

  async function confirmUnder13() {
    if (busy) return;
    setBusy(true);
    // Keep the age gate closed even if the network is unavailable.
    setAgeConfirmed(false);
    setAgeBlocked(true);
    setUnder13(true);
    try {
      if (account) {
        const lift = new Date();
        lift.setFullYear(lift.getFullYear() + 10);
        const { error } = await supabase.rpc("self_ban", {
          _caller_code: account.account_number,
          _reason: "age under 13",
          _lift_at: lift.toISOString(),
        });
        if (error) toast.error("Your age choice could not be saved to the server, but access remains blocked on this device.");
        else await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background p-6">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center shadow-2xl">
        <div className="text-4xl mb-4">🕯️</div>
        <h1 className="text-2xl font-semibold text-foreground">Age verification</h1>
        {!under13 ? (
          <>
            <p className="mt-3 text-sm text-muted-foreground">You must be at least 13 years old to use Sidethoughts.</p>
            <div className="mt-6 grid gap-3">
              <Button onClick={() => setAgeConfirmed(true)}>Yes, I'm 13 or older</Button>
              <Button variant="secondary" onClick={confirmUnder13} disabled={busy}>No, I'm younger than 13</Button>
            </div>
          </>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">Thanks for answering. Sidethoughts is not available to users under 13.</p>
            <p className="text-xs text-muted-foreground">Access will remain blocked. Please close this page.</p>
          </div>
        )}
      </div>
    </div>
  );
}
