import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";

export function Guidelines() {
  const { setGuidelinesAccepted } = useSession();
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-background p-6 overflow-y-auto">
      <div className="max-w-lg w-full rounded-2xl border border-border bg-card p-8 shadow-2xl my-8">
        <h1 className="text-2xl font-semibold text-foreground">Community guidelines</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Read these before joining. Breaking them can get you banned.
        </p>
        <ul className="mt-6 space-y-3 text-sm text-foreground">
          <li className="flex gap-3"><span>💜</span><span><b>Be kind.</b> People are here to hang out and be heard. React with support, not judgment.</span></li>
          <li className="flex gap-3"><span>🕶️</span><span><b>Stay anonymous.</b> Don't share personal info about yourself or others.</span></li>
          <li className="flex gap-3"><span>🚫</span><span><b>No slurs or harassment.</b> Certain words trigger an automatic 10-year ban.</span></li>
          <li className="flex gap-3"><span>🔞</span><span><b>Nothing sexual or graphic.</b> No sexual content, gore, or anything targeting minors.</span></li>
          <li className="flex gap-3"><span>🩹</span><span><b>No encouraging self-harm.</b> Never push someone toward hurting themselves or others.</span></li>
          <li className="flex gap-3"><span>🧠</span><span><b>Not a crisis service.</b> If you or someone else is in danger, please contact a local helpline.</span></li>
          <li className="flex gap-3"><span>📮</span><span><b>Report anything shady.</b> Use the ⋯ menu on any message.</span></li>
          <li className="flex gap-3"><span>🎂</span><span><b>13+ only, and be honest about your age.</b> Age rules exist to keep adults and minors from friending each other.</span></li>
          <li className="flex gap-3"><span>⚠️</span><span><b>Failing to follow any of these guidelines will get you banned.</b></span></li>
        </ul>
        <div className="mt-8 flex justify-end">
          <Button onClick={() => setGuidelinesAccepted(true)}>Got it</Button>
        </div>
      </div>
    </div>
  );
}