"use client";

import { Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface RecoveryCodesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  codes: string[];
}

export function RecoveryCodesDialog({
  open,
  onOpenChange,
  codes,
}: RecoveryCodesDialogProps) {
  function handleCopy() {
    const text = codes.join("\n");
    navigator.clipboard.writeText(text);
    toast.success("Recovery codes copied to clipboard");
  }

  function handleDownload() {
    const text = codes.join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "recovery-codes.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Recovery codes downloaded");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Save Your Recovery Codes</DialogTitle>
          <DialogDescription>
            Store these codes in a safe place. Each code can only be used once to
            sign in if you lose access to your authenticator app.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg bg-muted p-4">
          <div className="grid grid-cols-2 gap-2">
            {codes.map((code, i) => (
              <code
                key={i}
                className="text-center font-mono text-sm py-1"
              >
                {code}
              </code>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={handleCopy}
          >
            <Copy className="size-4 mr-2" />
            Copy
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={handleDownload}
          >
            <Download className="size-4 mr-2" />
            Download
          </Button>
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} className="w-full">
            I&apos;ve saved these codes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
