"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shield } from "lucide-react";
import { toast } from "sonner";
import { verifyMfaChallenge, verifyRecoveryCode } from "../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APP_NAME } from "@/lib/config";

type Mode = "totp" | "recovery";

export function MfaChallengeForm({ factorId }: { factorId: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("totp");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);

    try {
      if (mode === "totp") {
        const result = await verifyMfaChallenge(factorId, code);
        if (result.error) {
          setError(result.error);
          setPending(false);
          return;
        }
      } else {
        const result = await verifyRecoveryCode(code);
        if (result.error) {
          setError(result.error);
          setPending(false);
          return;
        }
        if (result.remainingCodes !== undefined && result.remainingCodes <= 3) {
          toast.warning(
            `You only have ${result.remainingCodes} recovery code${result.remainingCodes === 1 ? "" : "s"} remaining. Consider regenerating your codes in Settings.`
          );
        }
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("An unexpected error occurred. Please try again.");
      setPending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
          <Shield className="size-6 text-muted-foreground" />
        </div>
        <CardTitle className="text-2xl">{APP_NAME}</CardTitle>
        <CardDescription>
          {mode === "totp"
            ? "Enter the 6-digit code from your authenticator app"
            : "Enter one of your recovery codes"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "totp" ? (
            <div className="space-y-2">
              <Label htmlFor="totp-code">Verification code</Label>
              <Input
                id="totp-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                autoFocus
                autoComplete="one-time-code"
                required
              />
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="recovery-code">Recovery code</Label>
              <Input
                id="recovery-code"
                type="text"
                placeholder="Enter recovery code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoFocus
                autoComplete="off"
                required
              />
            </div>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Verifying..." : "Verify"}
          </Button>
        </form>
        <p className="text-sm text-center">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "totp" ? "recovery" : "totp");
              setCode("");
              setError(null);
            }}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            {mode === "totp"
              ? "Use a recovery code instead"
              : "Use authenticator app instead"}
          </button>
        </p>
      </CardContent>
    </Card>
  );
}
