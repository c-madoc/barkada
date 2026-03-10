"use client";

import { useRef } from "react";

interface DiffusionTextProps {
  content: string;
}

/**
 * Renders streaming diffusion model text.
 * Uses a single DOM element (no per-character spans) for performance.
 * A subtle opacity shift communicates that text is still refining —
 * the diffusion model's natural noise-to-coherent progression IS the effect.
 */
export function DiffusionText({ content }: DiffusionTextProps) {
  const prevContentRef = useRef("");
  const prev = prevContentRef.current;
  prevContentRef.current = content;

  // Text that hasn't changed at all is fully stable — show at full opacity.
  // Text that's still shifting gets a subtle fade to signal it's refining.
  const isStable = content === prev;

  return (
    <div
      className="whitespace-pre-wrap font-sans text-sm leading-relaxed transition-opacity duration-200"
      style={{ opacity: isStable ? 1 : 0.7 }}
    >
      {content}
      <span className="inline-block w-2 h-4 bg-primary/50 animate-pulse ml-0.5 align-middle" />
    </div>
  );
}
