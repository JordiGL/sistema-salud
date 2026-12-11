"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { authApi, setCurrentProfile } from "@/lib/api";
import { clearSessionData } from "@/lib/clear-session-data";
import { Button } from "@/components/ui/button";

/** La cuenta todavía no tiene acceso a ningún perfil. */
export function NoProfile({ userId }: { userId: string | null }) {
  // Al cerrar sesión solo se borran los pendientes de esta cuenta.
  setCurrentProfile(null, userId);
  const t = useTranslations("Profiles");
  const tDashboard = useTranslations("Dashboard");
  const router = useRouter();

  async function logout() {
    await authApi.logout().catch(() => undefined);
    await clearSessionData();
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">{t("noneTitle")}</h1>
      <p className="text-muted-foreground">{t("noneText")}</p>
      <Button variant="outline" onClick={logout}>
        {tDashboard("logout")}
      </Button>
    </div>
  );
}
