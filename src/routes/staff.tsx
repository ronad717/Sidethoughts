import { createFileRoute } from "@tanstack/react-router";
import { StaffSignIn } from "@/components/StaffAccess";

export const Route = createFileRoute("/staff")({ component: StaffSignIn });
