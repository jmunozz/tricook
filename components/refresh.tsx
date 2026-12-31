"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Menu à plusieurs : au retour dans l'app, puis toutes les 30 secondes, on demande si quelque chose a changé. On ne recharge que si oui. */
export function Refresh({ menuId, revision }: { menuId: string; revision: number }) {
  const router = useRouter();
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const response = await fetch(`/api/menus/${menuId}/revision`, { cache: "no-store" }).catch(() => null);
      if (!response || response.status >= 500) return; // Hors ligne ou serveur occupé : au prochain passage.
      if (!response.ok || Number(await response.text()) !== revision) router.refresh();
    };
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [router, menuId, revision]);
  return null;
}
