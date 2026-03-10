import { Platform, KeyboardAvoidingView, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";

type ScreenLayoutProps = {
  children: ReactNode;
  scroll?: boolean;
  hasForm?: boolean;
  variant?: "default" | "grouped";
  className?: string;
};

export function ScreenLayout({
  children,
  scroll = true,
  hasForm = false,
  variant = "default",
  className = "",
}: ScreenLayoutProps) {
  const content = scroll ? (
    <ScrollView
      className="flex-1"
      contentContainerClassName="pb-8"
      keyboardShouldPersistTaps={hasForm ? "handled" : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    children
  );

  const wrapped = hasForm ? (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1"
    >
      {content}
    </KeyboardAvoidingView>
  ) : (
    content
  );

  if (variant === "grouped") {
    return (
      <SafeAreaView className={`flex-1 bg-muted ${className}`} edges={["top"]}>
        {wrapped}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      className={`flex-1 bg-background ${className}`}
      edges={["top"]}
    >
      {wrapped}
    </SafeAreaView>
  );
}
