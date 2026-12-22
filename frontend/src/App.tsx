import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, setAuthToken } from "./api";
import { AdminShell } from "./components/AdminShell";
import { CustomerPortal } from "./components/CustomerPortal";
import { LoginView } from "./components/LoginView";
import type { SessionUser } from "./types";

type ViewMode = "admin" | "order" | "track";

function parseHash(): ViewMode {
  const h = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (h.startsWith("order")) return "order";
  if (h.startsWith("track")) return "track";
  return "admin";
}

export function App() {
  const qc = useQueryClient();
  const [view, setView] = useState<ViewMode>(parseHash);

  useEffect(() => {
    const onHash = () => setView(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function navigate(next: ViewMode) {
    window.location.hash = next === "admin" ? "#/admin" : `#/${next}`;
    setView(next);
  }

  const meQ = useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<{ user: SessionUser | null }>("/api/auth/me"),
    retry: false,
  });

  if (view === "order" || view === "track") {
    return (
      <CustomerPortal
        initialMode={view}
        onOpenAdmin={() => navigate("admin")}
      />
    );
  }

  if (meQ.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Loading Vinayaka PrintHub…</p>
        </div>
      </div>
    );
  }

  if (meQ.isError || !meQ.data?.user) {
    return (
      <LoginView
        onLogin={() => {
          qc.invalidateQueries({ queryKey: ["me"] });
        }}
        onBackToPortal={() => navigate("order")}
      />
    );
  }

  return (
    <AdminShell
      user={meQ.data.user}
      onOpenPortal={() => navigate("order")}
      onLogout={async () => {
        await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        setAuthToken(null);
        qc.invalidateQueries({ queryKey: ["me"] });
      }}
    />
  );
}
