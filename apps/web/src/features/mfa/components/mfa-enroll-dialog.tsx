"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { enrollMfa, verifyMfaEnrollment } from "../actions";

interface MfaEnrollDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (recoveryCodes: string[]) => void;
}

export function MfaEnrollDialog({
  open,
  onOpenChange,
  onSuccess,
}: MfaEnrollDialogProps) {
  const [loading, setLoading] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function startEnroll() {
      setLoading(true);
      setFactorId(null);
      setQrCode(null);
      setSecret(null);
      setCode("");
      setShowSecret(false);

      const result = await enrollMfa();

      if (cancelled) return;

      if (result.error) {
        toast.error(result.error);
        onOpenChange(false);
        setLoading(false);
        return;
      }

      setFactorId(result.factorId ?? null);
      setQrCode(result.uri ?? null);
      setSecret(result.secret ?? null);
      setLoading(false);
    }

    startEnroll();

    return () => {
      cancelled = true;
    };
  }, [open, onOpenChange]);

  async function handleVerify() {
    if (!factorId || code.length !== 6) return;

    setVerifying(true);
    const result = await verifyMfaEnrollment(factorId, code);

    if (result.error) {
      toast.error(result.error);
      setVerifying(false);
      return;
    }

    setVerifying(false);
    onOpenChange(false);
    onSuccess(result.recoveryCodes ?? []);
  }

  function handleCopySecret() {
    if (secret) {
      navigator.clipboard.writeText(secret);
      toast.success("Secret copied to clipboard");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={!verifying}>
        <DialogHeader>
          <DialogTitle>Set Up Two-Factor Authentication</DialogTitle>
          <DialogDescription>
            Scan the QR code with your authenticator app, then enter the
            verification code to enable 2FA.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* QR Code */}
            {qrCode && (
              <div className="flex justify-center">
                <div className="rounded-lg bg-white p-3">
                  <QRCodeSVG value={qrCode} size={200} />
                </div>
              </div>
            )}

            {/* Manual entry secret */}
            {secret && (
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">
                  Can&apos;t scan? Enter this key manually:
                </Label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-md bg-muted px-3 py-2 text-sm font-mono break-all">
                    {showSecret ? secret : "••••••••••••••••"}
                  </code>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowSecret(!showSecret)}
                  >
                    {showSecret ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleCopySecret}
                  >
                    <Copy className="size-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* Verification code input */}
            <div className="space-y-2">
              <Label htmlFor="totp-code">Verification code</Label>
              <Input
                id="totp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="text-center text-lg font-mono tracking-widest"
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={verifying}
          >
            Cancel
          </Button>
          <Button
            onClick={handleVerify}
            disabled={loading || code.length !== 6 || verifying}
          >
            {verifying ? "Verifying..." : "Verify & Enable"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
