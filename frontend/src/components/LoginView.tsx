import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { apiFetch, setAuthToken } from "../api";
import { BrandLogo } from "./BrandLogo";
import type { SessionUser } from "../types";

interface Props {
  onLogin: (user: SessionUser) => void;
  onBackToPortal: () => void;
}

export function LoginView({ onLogin, onBackToPortal }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ user: SessionUser; token?: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (res.token) setAuthToken(res.token);
      onLogin(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F6F7F9] px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 inline-flex justify-center">
            <BrandLogo size={56} className="shadow-md" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Vinayaka PrintHub</h1>
          <p className="mt-1 text-sm text-slate-500">Authorized staff &amp; administrator sign in</p>
        </div>

        <div className="pf-card p-6 sm:p-8">
          <form onSubmit={submit} autoComplete="off" className="space-y-4">
            <div>
              <label className="pf-label" htmlFor="login-email">
                Email Address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="off"
                required
                className="pf-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
              />
            </div>

            <div>
              <label className="pf-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                className="pf-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading} className="pf-btn-primary w-full py-2.5">
              <Lock className="h-4 w-4" />
              {loading ? "Signing in…" : "Sign In to Dashboard"}
            </button>
          </form>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Protected access · Sessions expire automatically
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToPortal}
          className="mx-auto mt-5 block text-sm font-medium text-slate-600 transition hover:text-blue-700"
        >
          Open Customer Print Portal
        </button>
      </div>
    </div>
  );
}
