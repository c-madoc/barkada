"use client";

import { useCallback, useState } from "react";
import { Shield, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  getMfaFactors,
  getRecoveryCodeCount,
  disableMfa,
  regenerateRecoveryCodes,
} from "../actions";
import { MfaEnrollDialog } from "./mfa-enroll-dialog";
import { RecoveryCodesDialog } from "./recovery-codes-dialog";

interface MfaFactor {
  id: string;
  friendly_name?: string;
  status: string;
}

interface MfaSetupCardProps {
  initialFactors: MfaFactor[];
  initialRecoveryCount: number;
}

export function MfaSetupCard({
  initialFactors,
  initialRecoveryCount,
}: MfaSetupCardProps) {
  const [factors, setFactors] = useState<MfaFactor[]>(initialFactors);
  const [recoveryCount, setRecoveryCount] = useState(initialRecoveryCount);

  // Enroll dialog
  const [enrollOpen, setEnrollOpen] = useState(false);

  // Recovery codes dialog (shown after enroll or regenerate)
  const [recoveryCodesOpen, setRecoveryCodesOpen] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  // Regenerate dialog
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [regenerateCode, setRegenerateCode] = useState("");
  const [regenerating, setRegenerating] = useState(false);

  // Disable dialog
  const [disableOpen, setDisableOpen] = useState(false);
  const [disableCode, setDisableCode] = useState("");
  const [disabling, setDisabling] = useState(false);

  const isEnabled = factors.length > 0;

  const loadData = useCallback(async () => {
    const [factorsResult, countResult] = await Promise.all([
      getMfaFactors(),
      getRecoveryCodeCount(),
    ]);

    if (factorsResult.factors) {
      setFactors(factorsResult.factors);
    }
    if (countResult.count !== undefined) {
      setRecoveryCount(countResult.count);
    }
  }, []);

  function handleEnrollSuccess(codes: string[]) {
    setRecoveryCodes(codes);
    setRecoveryCodesOpen(true);
    loadData();
    toast.success("Two-factor authentication enabled");
  }

  async function handleRegenerate() {
    if (!factors[0] || regenerateCode.length !== 6) return;

    setRegenerating(true);
    const result = await regenerateRecoveryCodes(factors[0].id, regenerateCode);

    if (result.error) {
      toast.error(result.error);
      setRegenerating(false);
      return;
    }

    setRegenerating(false);
    setRegenerateOpen(false);
    setRegenerateCode("");
    setRecoveryCodes(result.recoveryCodes ?? []);
    setRecoveryCodesOpen(true);
    loadData();
    toast.success("Recovery codes regenerated");
  }

  async function handleDisable() {
    if (!factors[0] || disableCode.length !== 6) return;

    setDisabling(true);
    const result = await disableMfa(factors[0].id, disableCode);

    if (result.error) {
      toast.error(result.error);
      setDisabling(false);
      return;
    }

    setDisabling(false);
    setDisableOpen(false);
    setDisableCode("");
    loadData();
    toast.success("Two-factor authentication disabled");
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="hidden md:block">
            Two-Factor Authentication
          </CardTitle>
          <CardDescription>
            Add an extra layer of security to your account using an
            authenticator app.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isEnabled ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950">
                <ShieldCheck className="size-5 text-green-600 dark:text-green-400 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium">
                    Two-factor authentication is enabled
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {recoveryCount} recovery{" "}
                    {recoveryCount === 1 ? "code" : "codes"} remaining
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRegenerateCode("");
                    setRegenerateOpen(true);
                  }}
                >
                  Regenerate recovery codes
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setDisableCode("");
                    setDisableOpen(true);
                  }}
                >
                  Disable 2FA
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-lg border p-4">
                <Shield className="size-5 text-muted-foreground shrink-0" />
                <div>
                  <p className="text-sm font-medium">
                    Two-factor authentication is not enabled
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Protect your account by requiring a verification code from
                    your authenticator app when signing in.
                  </p>
                </div>
              </div>

              <Button onClick={() => setEnrollOpen(true)}>
                Enable Two-Factor Authentication
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Enroll dialog */}
      <MfaEnrollDialog
        open={enrollOpen}
        onOpenChange={setEnrollOpen}
        onSuccess={handleEnrollSuccess}
      />

      {/* Recovery codes dialog */}
      <RecoveryCodesDialog
        open={recoveryCodesOpen}
        onOpenChange={setRecoveryCodesOpen}
        codes={recoveryCodes}
      />

      {/* Regenerate recovery codes dialog */}
      <Dialog
        open={regenerateOpen}
        onOpenChange={(open) => {
          if (!regenerating) {
            setRegenerateOpen(open);
            if (!open) setRegenerateCode("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate Recovery Codes</DialogTitle>
            <DialogDescription>
              Enter your authenticator code to generate new recovery codes. This
              will invalidate all existing codes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="regenerate-code">Verification code</Label>
            <Input
              id="regenerate-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={regenerateCode}
              onChange={(e) =>
                setRegenerateCode(
                  e.target.value.replace(/\D/g, "").slice(0, 6)
                )
              }
              className="text-center text-lg font-mono tracking-widest"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRegenerateOpen(false);
                setRegenerateCode("");
              }}
              disabled={regenerating}
            >
              Cancel
            </Button>
            <Button
              onClick={handleRegenerate}
              disabled={regenerateCode.length !== 6 || regenerating}
            >
              {regenerating ? "Regenerating..." : "Regenerate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable 2FA dialog */}
      <Dialog
        open={disableOpen}
        onOpenChange={(open) => {
          if (!disabling) {
            setDisableOpen(open);
            if (!open) setDisableCode("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Enter your authenticator code to disable 2FA. This will remove the
              extra security from your account and delete all recovery codes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="disable-code">Verification code</Label>
            <Input
              id="disable-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={disableCode}
              onChange={(e) =>
                setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="text-center text-lg font-mono tracking-widest"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDisableOpen(false);
                setDisableCode("");
              }}
              disabled={disabling}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDisable}
              disabled={disableCode.length !== 6 || disabling}
            >
              {disabling ? "Disabling..." : "Disable 2FA"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
