
import { useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import {
  forgotPassword,
  resetPassword,
} from "../lib/api";

import { useSeo } from "../lib/seo";
import { useAuth } from "../components/AuthProvider";
import { Notice } from "../components/bits";

function Field({
  label,
  name,
  type = "text",
  value,
  onChange,
  error,
  autoComplete,
  required = true,
}) {
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>

      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        className={`input w-full ${
          error ? "!border-red-500" : ""
        }`}
      />

      {error && (
        <p className="mt-1 text-xs text-red-700">
          {Array.isArray(error) ? error.join(" ") : error}
        </p>
      )}
    </div>
  );
}

function Shell({
  title,
  subtitle,
  children,
  path = "/login",
}) {
  useSeo({
    title,
    path,
    robots: "noindex, nofollow",
  });

  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8">
        <div className="text-center">
          <Link
            to="/"
            className="text-2xl font-bold tracking-tight text-brand"
          >
            MagicProperty
          </Link>

          <h1 className="mt-6 text-2xl font-bold text-ink">
            {title}
          </h1>

          <p className="mt-2 text-sm text-muted">
            {subtitle}
          </p>
        </div>

        {children}
      </div>
    </main>
  );
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const from = location.state?.from || "/";

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function submit(e) {
    e.preventDefault();

    setErr(null);
    setBusy(true);

    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (error) {
      setErr(error.message || "Unable to log in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title="Welcome back"
      subtitle="Log in to continue to MagicProperty."
      path="/login"
    >
      <form onSubmit={submit} className="space-y-4">
        {err && <Notice kind="error">{err}</Notice>}

        <Field
          label="Email"
          name="email"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />

        <Field
          label="Password"
          name="password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-brand hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary w-full disabled:opacity-60"
        >
          {busy ? "Logging in..." : "Log in"}
        </button>
      </form>

      <p className="text-center text-sm text-muted">
        Don't have an account?{" "}
        <Link
          to="/register"
          className="font-semibold text-brand hover:underline"
        >
          Sign up
        </Link>
      </p>
    </Shell>
  );
}

const ROLES = [
  [
    "buyer",
    "Buyer",
    "Browse, save, send inquiries and request services",
  ],
  [
    "seller",
    "Seller / owner",
    "List properties and answer buyers",
  ],
  [
    "provider",
    "Professional",
    "Offer services and get hired",
  ],
];

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [v, setV] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    password: "",
    role: location.state?.role === "seller" ? "seller" : "buyer",
  });

  const [errs, setErrs] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const set = (key) => (value) => {
    setV((current) => ({
      ...current,
      [key]: value,
    }));
  };

  async function submit(e) {
    e.preventDefault();

    setBusy(true);
    setErr(null);
    setErrs({});

    try {
      await register(v);

      navigate(
        location.state?.from || (v.role === "provider" || v.role === "seller" ? "/dashboard" : "/explore"),
        { replace: true }
      );
    } catch (error) {
      setErrs(error.fieldErrors ?? {});
      setErr(error.message || "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title="Create your account"
      subtitle="Free. Choose how you will use MagicProperty."
      path="/register"
    >
      <form onSubmit={submit} className="space-y-4">
        {err && <Notice kind="error">{err}</Notice>}

        <fieldset>
          <legend className="label">I am a</legend>

          <div className="space-y-2">
            {ROLES.map(([value, label, hint]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm ${
                  v.role === value
                    ? "border-brand bg-brand-50"
                    : "border-line"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={value}
                  checked={v.role === value}
                  onChange={() => set("role")(value)}
                  className="mt-1"
                />

                <span>
                  <b>{label}</b>
                  <span className="mt-1 block text-xs text-muted">
                    {hint}
                  </span>
                </span>
              </label>
            ))}
          </div>

          {errs.role && (
            <p className="mt-1 text-xs text-red-700">
              {errs.role}
            </p>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field
            label="First name"
            name="first_name"
            value={v.first_name}
            onChange={set("first_name")}
            error={errs.first_name}
            autoComplete="given-name"
          />

          <Field
            label="Last name"
            name="last_name"
            value={v.last_name}
            onChange={set("last_name")}
            error={errs.last_name}
            autoComplete="family-name"
            required={false}
          />
        </div>

        <Field
          label="Email"
          name="email"
          type="email"
          value={v.email}
          onChange={set("email")}
          error={errs.email}
          autoComplete="email"
        />

        <Field
          label="Phone"
          name="phone"
          type="tel"
          value={v.phone}
          onChange={set("phone")}
          error={errs.phone}
          autoComplete="tel"
          required={false}
        />

        <Field
          label="Password"
          name="password"
          type="password"
          value={v.password}
          onChange={set("password")}
          error={errs.password}
          autoComplete="new-password"
        />

        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary w-full disabled:opacity-60"
        >
          {busy ? "Creating..." : "Sign up"}
        </button>
      </form>

      <p className="text-sm text-muted">
        Already registered?{" "}
        <Link
          to="/login"
          className="font-semibold text-brand hover:underline"
        >
          Log in
        </Link>
      </p>
    </Shell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();

    setErr(null);
    setBusy(true);

    try {
      await forgotPassword(email.trim());
      setDone(true);
    } catch (error) {
      setErr(error.message || "Unable to send the reset link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title="Forgot your password?"
      subtitle="Enter your email address and we will send you a password reset link."
      path="/forgot-password"
    >
      {done ? (
        <div className="space-y-4">
          <Notice kind="ok">
            If that email exists, a reset link has been sent.
          </Notice>

          <p className="text-sm text-muted">
            Check your inbox and follow the link to create a new password.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {err && <Notice kind="error">{err}</Notice>}

          <Field
            label="Email"
            name="email"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
          />

          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary w-full disabled:opacity-60"
          >
            {busy ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}

      <p className="text-sm">
        <Link
          to="/login"
          className="font-semibold text-brand hover:underline"
        >
          Back to login
        </Link>
      </p>
    </Shell>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const uid = searchParams.get("uid") || "";
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();

    setErr(null);

    if (!uid || !token) {
      setErr("This password reset link is incomplete or invalid.");
      return;
    }

    if (password !== confirmPassword) {
      setErr("The passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      await resetPassword({
        uid,
        token,
        new_password: password,
      });

      setDone(true);
    } catch (error) {
      setErr(
        error.message ||
          "Unable to reset your password. The link may have expired."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title="Create a new password"
      subtitle="Choose a new password for your MagicProperty account."
      path="/reset-password"
    >
      {done ? (
        <div className="space-y-4">
          <Notice kind="ok">
            Your password has been reset successfully.
          </Notice>

          <button
            type="button"
            onClick={() => navigate("/login", { replace: true })}
            className="btn btn-primary w-full"
          >
            Continue to login
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {err && <Notice kind="error">{err}</Notice>}

          <Field
            label="New password"
            name="new_password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />

          <Field
            label="Confirm new password"
            name="confirm_password"
            type="password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
          />

          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary w-full disabled:opacity-60"
          >
            {busy ? "Resetting password..." : "Reset password"}
          </button>
        </form>
      )}

      {!done && (
        <p className="text-sm">
          <Link
            to="/login"
            className="font-semibold text-brand hover:underline"
          >
            Back to login
          </Link>
        </p>
      )}
    </Shell>
  );
}
