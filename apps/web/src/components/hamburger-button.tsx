"use client";

interface HamburgerButtonProps {
  isOpen: boolean;
  onClick: () => void;
}

export function HamburgerButton({ isOpen, onClick }: HamburgerButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex size-10 shrink-0 items-center justify-center"
      aria-label={isOpen ? "Close menu" : "Open menu"}
      aria-expanded={isOpen}
    >
      <span
        className="absolute h-0.5 w-5 bg-current transition-all duration-300 ease-in-out"
        style={{
          transform: isOpen
            ? "translateY(0px) rotate(45deg)"
            : "translateY(-6px) rotate(0deg)",
        }}
      />
      <span
        className="absolute h-0.5 w-5 bg-current transition-all duration-300 ease-in-out"
        style={{ opacity: isOpen ? 0 : 1 }}
      />
      <span
        className="absolute h-0.5 w-5 bg-current transition-all duration-300 ease-in-out"
        style={{
          transform: isOpen
            ? "translateY(0px) rotate(-45deg)"
            : "translateY(6px) rotate(0deg)",
        }}
      />
    </button>
  );
}
