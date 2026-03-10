"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConfirmationStepProps {
  name: string;
  input: Record<string, unknown>;
  tokenId: string;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}

export function ConfirmationStep({ name, input, tokenId, onApprove, onDeny }: ConfirmationStepProps) {
  const [responded, setResponded] = useState(false);
  const [response, setResponse] = useState<"approved" | "denied" | null>(null);

  const handleApprove = async () => {
    setResponded(true);
    setResponse("approved");
    await onApprove(tokenId);
  };

  const handleDeny = async () => {
    setResponded(true);
    setResponse("denied");
    await onDeny(tokenId);
  };

  return (
    <div className="my-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-amber-600 dark:text-amber-400">
        <ShieldAlert className="h-4 w-4" />
        Agent wants to: {name}
      </div>
      <pre className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto max-h-40 overflow-y-auto">
        {JSON.stringify(input, null, 2)}
      </pre>
      {!responded ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={handleApprove}>
            Approve
          </Button>
          <Button size="sm" variant="outline" onClick={handleDeny}>
            Deny
          </Button>
        </div>
      ) : (
        <p className={cn(
          "mt-2 text-xs font-medium",
          response === "approved" ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
        )}>
          {response === "approved" ? "Approved" : "Denied"}
        </p>
      )}
    </div>
  );
}
