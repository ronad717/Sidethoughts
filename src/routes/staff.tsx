import { createFileRoute } from "@tanstack/react-router";
import { StaffSignIn } from "@/components/StaffAccess";

export const Route = createFileRoute("/staff")({
  component: StaffSignIn,
  // Production still uses the Supabase session, where this page does not work yet.
  errorComponent: () => <p className="p-6 text-center text-foreground">Staff sign-in is not available here yet.</p>,
});
