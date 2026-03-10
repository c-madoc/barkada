import { Switch as RNSwitch } from "react-native";
import { useThemeColor } from "@/hooks/use-theme-color";

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
};

export function Switch({ checked, onCheckedChange, disabled }: SwitchProps) {
  const trackOff = useThemeColor("border");
  const trackOn = useThemeColor("primary");
  const iosBg = useThemeColor("border");

  return (
    <RNSwitch
      value={checked}
      onValueChange={onCheckedChange}
      disabled={disabled}
      trackColor={{ false: trackOff, true: trackOn }}
      thumbColor="rgb(255, 255, 255)"
      ios_backgroundColor={iosBg}
    />
  );
}
