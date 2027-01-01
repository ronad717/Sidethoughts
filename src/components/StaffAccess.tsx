// Developer and moderator sign-in. Visitors never need to sign in.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { API, STAFF, useSession } from "@/lib/session-cf";

function signOut() {
  localStorage.removeItem(STAFF);
  window.location.assign("/");
}

// Shown under Settings, Account, which only staff can see.
export function StaffAccount() {
  const { account } = useSession();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Signed in as <b className="text-foreground">{account?.username}</b> ({account?.is_creator ? "developer" : "moderator"}).
      </p>
      {!account?.is_creator && (
        <p className="text-xs text-muted-foreground">If you sign out, you will need a new invite to sign back in.</p>
      )}
      <Button variant="secondary" className="w-full" onClick={signOut}>Sign out on this device</Button>
    </div>
  );
}

export function StaffSignIn() {
  const { account } = useSession();
  const [passphrase, setPassphrase] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  async function signIn(path: string, body: object) {
    setError("");
    try {
      const res = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Sign-in failed"); return; }
      localStorage.setItem(STAFF, data.token);
      window.location.assign("/");
    } catch {
      setError("Could not reach the server");
    }
  }

  return (
    <main className="mx-auto max-w-sm space-y-6 p-6 text-foreground">
      <h1 className="text-2xl font-semibold">Staff sign-in</h1>
      {account?.is_creator || account?.is_moderator ? (
        <>
          <StaffAccount />
          <a href="/" className="block text-sm text-primary underline">Back to the site</a>
        </>
      ) : (
        <>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void signIn("/v1/staff/login", { passphrase }); }}>
            <Label htmlFor="passphrase">Developer passphrase</Label>
            <Input id="passphrase" type="password" autoComplete="current-password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
            <Button type="submit" className="w-full" disabled={!passphrase}>Sign in as developer</Button>
          </form>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void signIn("/v1/staff/redeem", { code: code.trim() }); }}>
            <Label htmlFor="invite">Moderator invite code</Label>
            <Input id="invite" value={code} onChange={(e) => setCode(e.target.value)} />
            <Button type="submit" variant="secondary" className="w-full" disabled={!code.trim()}>Join as moderator</Button>
          </form>
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
