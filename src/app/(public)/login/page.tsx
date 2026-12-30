import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSchoolContext } from "@/lib/queries";
import { LoginForm } from "./LoginForm";

interface LoginPageProps {
  searchParams: Promise<{
    tab?: string;
    code?: string;
    next?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [session, school, params] = await Promise.all([
    getSession(),
    getSchoolContext(),
    searchParams,
  ]);

  if (session) {
    redirect(params.next?.startsWith("/") ? params.next : "/dashboard");
  }

  const initialTab =
    params.tab === "invite" || Boolean(params.code) ? "invite" : "login";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:px-6">
      <LoginForm
        schoolName={school.settings.schoolName}
        schoolType={school.settings.schoolType}
        periodLabel={school.activePeriod?.label ?? "2026/2027"}
        activeDivisionCount={school.activeDivisionCount}
        dbConnected={school.dbConnected}
        initialTab={initialTab}
        initialInviteCode={params.code ?? ""}
        nextPath={params.next ?? "/dashboard"}
      />
    </main>
  );
}
