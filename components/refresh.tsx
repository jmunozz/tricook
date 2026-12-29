"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Menu à plusieurs : on recharge au retour dans l'app, et toutes les 30 secondes tant qu'elle est visible. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [router]);
  return null;
}
