import { View } from "react-native";
import { Children, isValidElement } from "react";
import type { ReactNode } from "react";
import { Separator } from "./separator";

type SettingsGroupProps = {
  children: ReactNode;
  className?: string;
};

export function SettingsGroup({ children, className = "" }: SettingsGroupProps) {
  const validChildren = Children.toArray(children).filter(isValidElement);

  return (
    <View className={`rounded-xl bg-card mx-5 overflow-hidden ${className}`}>
      {validChildren.map((child, index) => (
        <View key={index}>
          {index > 0 && <Separator inset />}
          {child}
        </View>
      ))}
    </View>
  );
}
