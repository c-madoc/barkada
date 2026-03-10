import { View } from "react-native";

type SeparatorProps = {
  inset?: boolean;
  className?: string;
};

export function Separator({ inset = false, className = "" }: SeparatorProps) {
  return (
    <View
      className={`border-t border-border ${inset ? "ml-11" : ""} ${className}`}
    />
  );
}
