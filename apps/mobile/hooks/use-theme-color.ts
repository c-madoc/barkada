import { useColorScheme } from "nativewind";

const lightColors: Record<string, string> = {
  background: "rgb(255, 255, 255)",
  foreground: "rgb(23, 23, 23)",
  card: "rgb(255, 255, 255)",
  "card-foreground": "rgb(23, 23, 23)",
  primary: "rgb(23, 23, 23)",
  "primary-foreground": "rgb(250, 250, 250)",
  secondary: "rgb(245, 245, 245)",
  "secondary-foreground": "rgb(23, 23, 23)",
  muted: "rgb(245, 245, 245)",
  "muted-foreground": "rgb(115, 115, 115)",
  accent: "rgb(245, 245, 245)",
  "accent-foreground": "rgb(23, 23, 23)",
  destructive: "rgb(220, 38, 38)",
  "destructive-foreground": "rgb(255, 255, 255)",
  border: "rgb(229, 229, 229)",
  input: "rgb(229, 229, 229)",
  ring: "rgb(23, 23, 23)",
  success: "rgb(22, 163, 74)",
  "success-foreground": "rgb(255, 255, 255)",
  warning: "rgb(217, 119, 6)",
  "warning-foreground": "rgb(255, 255, 255)",
  info: "rgb(37, 99, 235)",
  "info-foreground": "rgb(255, 255, 255)",
};

const darkColors: Record<string, string> = {
  background: "rgb(23, 23, 23)",
  foreground: "rgb(250, 250, 250)",
  card: "rgb(30, 30, 30)",
  "card-foreground": "rgb(250, 250, 250)",
  primary: "rgb(250, 250, 250)",
  "primary-foreground": "rgb(23, 23, 23)",
  secondary: "rgb(40, 40, 40)",
  "secondary-foreground": "rgb(250, 250, 250)",
  muted: "rgb(40, 40, 40)",
  "muted-foreground": "rgb(163, 163, 163)",
  accent: "rgb(40, 40, 40)",
  "accent-foreground": "rgb(250, 250, 250)",
  destructive: "rgb(220, 38, 38)",
  "destructive-foreground": "rgb(255, 255, 255)",
  border: "rgb(55, 55, 55)",
  input: "rgb(55, 55, 55)",
  ring: "rgb(212, 212, 212)",
  success: "rgb(34, 197, 94)",
  "success-foreground": "rgb(255, 255, 255)",
  warning: "rgb(245, 158, 11)",
  "warning-foreground": "rgb(255, 255, 255)",
  info: "rgb(59, 130, 246)",
  "info-foreground": "rgb(255, 255, 255)",
};

export type ThemeColor = keyof typeof lightColors;

export function useThemeColor(color: ThemeColor): string {
  const { colorScheme } = useColorScheme();
  const colors = colorScheme === "dark" ? darkColors : lightColors;
  return colors[color] ?? lightColors[color];
}
