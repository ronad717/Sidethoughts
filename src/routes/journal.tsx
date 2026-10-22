import { createFileRoute } from "@tanstack/react-router";
import { DiaryFullScreen } from "@/components/DiaryPanel";
import { AgeGate } from "@/components/AgeGate";
import { Welcome } from "@/components/Welcome";
import { Guidelines } from "@/components/Guidelines";
import { BanScreen } from "@/components/BanScreen";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/journal")({ component: JournalPage });

function JournalPage() {
  const { loading, activeBan, ageBlocked, welcomeSeen, ageConfirmed, guidelinesAccepted } = useSession();

  if (loading) return <div className="min-h-screen grid place-items-center text-muted-foreground">loading...</div>;
  if (activeBan) return <BanScreen />;
  if (ageBlocked) return <AgeGate />;
  if (!welcomeSeen) return <Welcome />;
  if (!ageConfirmed) return <AgeGate />;
  if (!guidelinesAccepted) return <Guidelines />;

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-background">
      <DiaryFullScreen onBack={() => { window.location.assign("/"); }} />
    </div>
  );
}
