import { AuthShell } from "@/components/layout/AuthShell";
import { EmailChangePanel } from "./EmailChangePanel";

// Change the signed-in account's email (Supabase's standard, double-confirmed email change), and the
// landing page for those confirmation links (app/auth/confirm/route.ts adds ?status=). Reachable
// without a session so a link opened on another device still shows its result.
export default function AccountEmailPage({ searchParams }: { searchParams: { status?: string } }) {
  return (
    <AuthShell
      quote="“One click, and my design world opened up.”"
    >
      <EmailChangePanel status={searchParams.status ?? null} />
    </AuthShell>
  );
}
