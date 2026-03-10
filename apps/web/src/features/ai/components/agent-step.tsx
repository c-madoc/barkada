"use client";

import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface AgentStepProps {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  loading?: boolean;
}

export function AgentStep({ icon, label, children, defaultOpen = false, loading = false }: AgentStepProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="my-2">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full text-left"
      >
        <ChevronRight className={cn("h-3 w-3 transition-transform", open && "rotate-90")} />
        {icon}
        <span>{label}</span>
        {loading && <Loader2 className="h-3 w-3 animate-spin ml-auto" />}
      </button>
      {open && (
        <div className="ml-5 mt-1 text-xs text-muted-foreground border-l pl-3 py-1">
          {children}
        </div>
      )}
    </div>
  );
}
