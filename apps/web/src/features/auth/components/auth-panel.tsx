"use client";

import { useState, useActionState, useEffect, useCallback } from "react";
import { useTheme } from "next-themes";
import { Sun, Moon, Monitor, Terminal, User } from "lucide-react";
import { signIn, signUp, requestPasswordReset } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { GoogleSignInButton } from "./google-sign-in-button";

const supabase = createClient();
import { WaitlistForm } from "@/features/waitlist/components/waitlist-form";

function OrDivider() {
  return (
    <div className="relative">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card px-2 text-muted-foreground">or</span>
      </div>
    </div>
  );
}

function SignUpForm({
  inviteToken,
  inviteEmail,
  inviteFirstName,
  inviteLastName,
  waitlistToken,
  defaultFirstName,
  defaultLastName,
}: {
  inviteToken?: string;
  inviteEmail?: string;
  inviteFirstName?: string;
  inviteLastName?: string;
  waitlistToken?: string;
  defaultFirstName?: string;
  defaultLastName?: string;
}) {
  const [agreed, setAgreed] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (_prev: { error: string } | null, formData: FormData) => {
      const result = await signUp(formData);
      return result ?? null;
    },
    null
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Create an account</h1>
        {inviteToken ? (
          <p className="text-sm text-primary font-medium">
            You&apos;ve been invited! Create your account below.
          </p>
        ) : waitlistToken ? (
          <p className="text-sm text-primary font-medium">
            Your spot is ready! Create your account below.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Enter your details to get started
          </p>
        )}
      </div>
      <GoogleSignInButton inviteToken={inviteToken} />
      <OrDivider />
      {state?.error && (
        <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
          {state.error}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="first_name">First name</Label>
          <Input
            id="first_name"
            name="first_name"
            placeholder="John"
            defaultValue={defaultFirstName || inviteFirstName}
            readOnly={!!waitlistToken}
            className={waitlistToken ? "bg-muted" : ""}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="last_name">Last name</Label>
          <Input
            id="last_name"
            name="last_name"
            placeholder="Doe"
            defaultValue={defaultLastName || inviteLastName}
            readOnly={!!waitlistToken}
            className={waitlistToken ? "bg-muted" : ""}
            required
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-email">Email</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          defaultValue={inviteEmail}
          readOnly={!!inviteToken || !!waitlistToken}
          className={inviteToken || waitlistToken ? "bg-muted" : ""}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          name="password"
          type="password"
          placeholder="Create a password"
          required
          minLength={6}
        />
      </div>
      <div className="flex items-start gap-2">
        <Checkbox
          id="terms"
          checked={agreed}
          onCheckedChange={(checked) => setAgreed(checked === true)}
          required
        />
        <Label htmlFor="terms" className="text-sm leading-snug font-normal">
          I agree to the{" "}
          <Link href="/terms" className="text-primary underline">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
        </Label>
      </div>
      {waitlistToken && (
        <input type="hidden" name="waitlist_token" value={waitlistToken} />
      )}
      {inviteToken && (
        <input type="hidden" name="invite_token" value={inviteToken} />
      )}
      <Button type="submit" className="w-full" disabled={pending || !agreed}>
        {pending ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error: string } | null, formData: FormData) => {
      const result = await signIn(formData);
      return result ?? null;
    },
    null
  );

  const handleDevLogin = useCallback(() => {
    const emailInput = document.getElementById("signin-email") as HTMLInputElement;
    const passwordInput = document.getElementById("signin-password") as HTMLInputElement;
    const form = emailInput?.closest("form");
    if (emailInput && passwordInput && form) {
      emailInput.value = "admin@app.com";
      passwordInput.value = "123123123";
      form.requestSubmit();
    }
  }, []);

  const handleUserLogin = useCallback(() => {
    const emailInput = document.getElementById("signin-email") as HTMLInputElement;
    const passwordInput = document.getElementById("signin-password") as HTMLInputElement;
    const form = emailInput?.closest("form");
    if (emailInput && passwordInput && form) {
      emailInput.value = "user@app.com";
      passwordInput.value = "321321321";
      form.requestSubmit();
    }
  }, []);

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Enter your email and password to access your account
        </p>
      </div>
      <GoogleSignInButton />
      <OrDivider />
      <div className="space-y-2">
        <Label htmlFor="signin-email">Email</Label>
        <Input
          id="signin-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          required
          className={state?.error ? "border-destructive focus-visible:ring-destructive/30" : ""}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signin-password">Password</Label>
        <Input
          id="signin-password"
          name="password"
          type="password"
          placeholder="Your password"
          required
          minLength={6}
          className={state?.error ? "border-destructive focus-visible:ring-destructive/30" : ""}
        />
        {state?.error && (
          <p className="text-sm text-destructive">{state.error}</p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in..." : "Sign in"}
      </Button>
      <p className="text-sm text-center">
        <button
          type="button"
          onClick={onForgot}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          Forgot your password?
        </button>
      </p>
      {process.env.NODE_ENV === "development" && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDevLogin}
            className="flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-foreground border border-dashed border-muted-foreground/25 hover:border-muted-foreground/50 rounded-md py-2 transition-colors"
          >
            <Terminal className="h-3 w-3" />
            Admin Login
          </button>
          <button
            type="button"
            onClick={handleUserLogin}
            className="flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-foreground border border-dashed border-muted-foreground/25 hover:border-muted-foreground/50 rounded-md py-2 transition-colors"
          >
            <User className="h-3 w-3" />
            User Login
          </button>
        </div>
      )}
    </form>
  );
}

function ForgotPasswordInline({
  onBack,
}: {
  onBack: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error?: string; message?: string } | null, formData: FormData) => {
      const result = await requestPasswordReset(_prev, formData);
      return result ?? null;
    },
    null
  );

  useEffect(() => {
    if (state?.message) {
      const timer = setTimeout(() => {
        onBack();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [state?.message, onBack]);

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Reset password</h1>
        <p className="text-sm text-muted-foreground">
          Enter your email and we&apos;ll send you a reset link
        </p>
      </div>
      {state?.error && (
        <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
          {state.error}
        </div>
      )}
      {state?.message ? (
        <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md text-center">
          {state.message}
        </div>
      ) : (
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="forgot-email">Email</Label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      )}
      <p className="text-sm text-center">
        <button
          type="button"
          onClick={onBack}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          Back to sign in
        </button>
      </p>
    </div>
  );
}

type AuthMode = "signin" | "signup" | "forgot";

export function AuthPanel({
  message,
  mode,
  inviteToken,
  inviteEmail,
  inviteFirstName,
  inviteLastName,
  signupsEnabled: signupsEnabledProp = true,
  waitlistToken,
  waitlistEntry,
}: {
  message?: string;
  mode?: string;
  inviteToken?: string;
  inviteEmail?: string;
  inviteFirstName?: string;
  inviteLastName?: string;
  signupsEnabled?: boolean;
  waitlistToken?: string;
  waitlistEntry?: { email: string; first_name: string; last_name: string } | null;
}) {
  const [authMode, setAuthMode] = useState<AuthMode>(
    mode === "signin" ? "signin" : "signup"
  );
  const [forgotKey, setForgotKey] = useState(0);
  const [signupsEnabled, setSignupsEnabled] = useState(signupsEnabledProp);
  const isSignIn = authMode === "signin" || authMode === "forgot";
  const isForgot = authMode === "forgot";

  const handleForgot = useCallback(() => setAuthMode("forgot"), []);
  const handleBackToSignIn = useCallback(() => {
    setAuthMode("signin");
    setTimeout(() => setForgotKey((k) => k + 1), 1000);
  }, []);

  // Determine whether to show waitlist form instead of signup
  const showWaitlistForm = !signupsEnabled && !inviteToken && !waitlistToken;

  // When waitlist token is valid, compute pre-fill props for signup form
  const signupEmail = waitlistEntry?.email ?? inviteEmail;
  const signupFirstName = waitlistEntry?.first_name;
  const signupLastName = waitlistEntry?.last_name;

  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Subscribe to real-time changes to allow_signups setting.
  // No auth.getSession() wait needed — this is an unauthenticated page
  // and the anon key has RLS read access for app_settings.
  useEffect(() => {
    const channel = supabase
      .channel(`allow-signups:${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "app_settings",
          filter: "key=eq.allow_signups",
        },
        (payload) => {
          const newValue = (payload.new as { value: boolean }).value;
          setSignupsEnabled(newValue === true);
        }
      )
      .subscribe((status, err) => {
        if (err) console.error("[allow-signups] Realtime error:", err);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Header — app name + theme toggle */}
      <div className="flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 text-lg font-bold text-foreground hover:text-foreground/80 transition-colors">
          {APP_NAME}
        </Link>
        <div className="flex items-center rounded-md border p-0.5">
          {[
            { value: "light", icon: Sun },
            { value: "dark", icon: Moon },
            { value: "system", icon: Monitor },
          ].map(({ value, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setTheme(value)}
              className={`flex h-7 w-7 items-center justify-center rounded-sm transition-colors ${
                mounted && theme === value
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              aria-label={`${value} theme`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md text-center">
          {message}
        </div>
      )}

      {/* Desktop layout (md+) */}
      <div className="hidden md:block">
        <div className="relative w-full rounded-xl shadow-lg dark:shadow-none border dark:border-border/50 overflow-hidden bg-card" style={{ minHeight: "520px" }}>
          {/* Sign Up / Waitlist form — left side */}
          <div
            className="absolute inset-y-0 left-0 w-1/2 flex items-center justify-center p-8 transition-opacity duration-500"
            style={{ opacity: isSignIn ? 0 : 1, pointerEvents: isSignIn ? "none" : "auto" }}
          >
            <div className="w-full max-w-sm">
              {showWaitlistForm ? (
                <WaitlistForm />
              ) : (
                <SignUpForm
                  inviteToken={inviteToken}
                  inviteEmail={signupEmail}
                  inviteFirstName={inviteFirstName}
                  inviteLastName={inviteLastName}
                  waitlistToken={waitlistToken}
                  defaultFirstName={signupFirstName}
                  defaultLastName={signupLastName}
                />
              )}
            </div>
          </div>

          {/* Sign In / Forgot Password — right side */}
          <div
            className="absolute inset-y-0 right-0 w-1/2 overflow-hidden transition-opacity duration-500"
            style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
          >
            {/* Sign In form */}
            <div
              className="absolute inset-0 flex items-center justify-center p-8 transition-all duration-500 ease-in-out"
              style={{
                transform: isForgot ? "translateY(-100%)" : "translateY(0)",
                opacity: isForgot ? 0 : 1,
              }}
            >
              <div className="w-full max-w-sm">
                <SignInForm onForgot={handleForgot} />
              </div>
            </div>

            {/* Forgot Password form */}
            <div
              className="absolute inset-0 flex items-center justify-center p-8 transition-all duration-500 ease-in-out"
              style={{
                transform: isForgot ? "translateY(0)" : "translateY(100%)",
                opacity: isForgot ? 1 : 0,
                pointerEvents: isForgot ? "auto" : "none",
              }}
            >
              <div className="w-full max-w-sm">
                <ForgotPasswordInline key={forgotKey} onBack={handleBackToSignIn} />
              </div>
            </div>
          </div>

          {/* Sliding overlay panel */}
          <div
            className="absolute inset-y-0 w-1/2 bg-primary text-primary-foreground flex items-center justify-center p-8 transition-transform duration-500 ease-in-out z-10"
            style={{ right: 0, transform: isSignIn ? "translateX(-100%)" : "translateX(0)" }}
          >
            <div className="text-center space-y-6">
              <h2 className="text-3xl font-bold">
                {isSignIn ? "Welcome Back!" : "Hello, Friend!"}
              </h2>
              <p className="text-primary-foreground/70">
                {isSignIn
                  ? showWaitlistForm
                    ? "Interested? Join the waitlist to reserve your spot"
                    : "New here? Enter your personal details and start your journey with us"
                  : "Already have an account? Sign in to pick up where you left off"}
              </p>
              <Button
                variant="outline"
                className="border-2 border-primary-foreground text-primary-foreground bg-transparent hover:bg-primary-foreground hover:text-primary dark:bg-primary-foreground dark:text-primary dark:hover:bg-primary-foreground/80"
                onClick={() => setAuthMode(isSignIn ? "signup" : "signin")}
              >
                {isSignIn ? (showWaitlistForm ? "Join Waitlist" : "Sign Up") : "Sign In"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile layout (below md) */}
      <div className="block md:hidden">
        <div className="relative w-full rounded-xl shadow-lg dark:shadow-none border dark:border-border/50 overflow-hidden bg-card" style={{ minHeight: "580px" }}>
          {/* Forms area — top */}
          <div className="relative" style={{ minHeight: "460px" }}>
            {/* Sign Up / Waitlist form */}
            <div
              className="absolute inset-0 flex items-center justify-center p-6 transition-opacity duration-500"
              style={{ opacity: isSignIn ? 0 : 1, pointerEvents: isSignIn ? "none" : "auto" }}
            >
              <div className="w-full max-w-sm">
                {showWaitlistForm ? (
                  <WaitlistForm />
                ) : (
                  <SignUpForm
                    inviteToken={inviteToken}
                    inviteEmail={signupEmail}
                    inviteFirstName={inviteFirstName}
                    inviteLastName={inviteLastName}
                    waitlistToken={waitlistToken}
                    defaultFirstName={signupFirstName}
                    defaultLastName={signupLastName}
                  />
                )}
              </div>
            </div>

            {/* Sign In / Forgot Password */}
            <div
              className="absolute inset-0 overflow-hidden transition-opacity duration-500"
              style={{ opacity: isSignIn ? 1 : 0, pointerEvents: isSignIn ? "auto" : "none" }}
            >
              {/* Sign In form */}
              <div
                className="absolute inset-0 flex items-center justify-center p-6 transition-all duration-500 ease-in-out"
                style={{
                  transform: isForgot ? "translateY(-100%)" : "translateY(0)",
                  opacity: isForgot ? 0 : 1,
                }}
              >
                <div className="w-full max-w-sm">
                  <SignInForm onForgot={handleForgot} />
                </div>
              </div>

              {/* Forgot Password form */}
              <div
                className="absolute inset-0 flex items-center justify-center p-6 transition-all duration-500 ease-in-out"
                style={{
                  transform: isForgot ? "translateY(0)" : "translateY(100%)",
                  opacity: isForgot ? 1 : 0,
                  pointerEvents: isForgot ? "auto" : "none",
                }}
              >
                <div className="w-full max-w-sm">
                  <ForgotPasswordInline key={forgotKey} onBack={handleBackToSignIn} />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom panel */}
          <div className="bg-primary text-primary-foreground p-6 text-center space-y-3">
            <h2 className="text-xl font-bold">
              {isSignIn ? "Welcome Back!" : "Hello, Friend!"}
            </h2>
            <p className="text-sm text-primary-foreground/70">
              {isSignIn
                ? showWaitlistForm
                  ? "Interested? Join the waitlist to reserve your spot"
                  : "New here? Enter your personal details and start your journey with us"
                : "Already have an account? Sign in to pick up where you left off"}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="border-2 border-primary-foreground text-primary-foreground bg-transparent hover:bg-primary-foreground hover:text-primary dark:bg-primary-foreground dark:text-primary dark:hover:bg-primary-foreground/80"
              onClick={() => setAuthMode(isSignIn ? "signup" : "signin")}
            >
              {isSignIn ? (showWaitlistForm ? "Join Waitlist" : "Sign Up") : "Sign In"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
