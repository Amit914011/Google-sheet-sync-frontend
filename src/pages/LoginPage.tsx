import * as React from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, Sheet } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { getErrorMessage } from "@/lib/api";

export default function LoginPage() {
  const { user, loading: sessionLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identity, setIdentity] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");

  if (sessionLoading) return <div className="auth-loading" role="status">Checking your session…</div>;
  if (user) return <Navigate to="/" replace />;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!identity.trim() || !password) { setError("Enter your username or email and password."); return; }
    setSubmitting(true);
    try {
      await login(identity.trim(), password);
      const destination = (location.state as { from?: string } | null)?.from || "/";
      navigate(destination, { replace: true });
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally { setSubmitting(false); }
  };

  return (
    <main className="login-scene">
      <div className="login-orb login-orb-blue" aria-hidden="true" />
      <div className="login-orb login-orb-violet" aria-hidden="true" />
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand"><span className="brand-mark"><Sheet size={20} /></span><span>Sheets<span className="brand-light">Auto</span></span></div>
        <div className="login-heading">
          <div className="login-kicker"><ShieldCheck size={14} /> SECURE WORKSPACE</div>
          <h1 id="login-title">Welcome back</h1>
          <p>Sign in to manage your Google Sheets integrations.</p>
        </div>
        <form onSubmit={submit} noValidate>
          <label className="auth-label" htmlFor="identity">Username or email</label>
          <input id="identity" className="auth-input" autoComplete="username" value={identity} onChange={(e) => setIdentity(e.target.value)} placeholder="you@company.com" required />
          <div className="auth-password-label"><label className="auth-label" htmlFor="password">Password</label></div>
          <div className="password-wrap">
            <LockKeyhole size={17} aria-hidden="true" />
            <input id="password" className="auth-input" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required />
            <button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button className="login-submit" type="submit" disabled={submitting}>
            {submitting ? <><span className="button-spinner" /> Signing in…</> : <>Sign in <ArrowRight size={17} /></>}
          </button>
        </form>
        <div className="login-footnote"><LockKeyhole size={14} /> Protected with encrypted, server-side sessions</div>
      </section>
      <p className="login-caption">One calm place to keep every sheet in sync.</p>
    </main>
  );
}
