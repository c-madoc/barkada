import { forwardRef, useCallback, useMemo, useState } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import BottomSheet, { BottomSheetView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/auth-provider";
import { APP_NAME } from "@procraft/shared";

export const OnboardingSheet = forwardRef<BottomSheet>(
  function OnboardingSheet(_props, ref) {
    const { colorScheme } = useColorScheme();
    const isDark = colorScheme === "dark";
    const { user, profile, refreshProfile } = useAuth();
    const router = useRouter();
    const [dismissing, setDismissing] = useState(false);

    const snapPoints = useMemo(() => ["45%"], []);

    const emailVerified = !!user?.email_confirmed_at;
    const avatarUploaded = !!profile?.avatar_url;
    const completedCount = [emailVerified, avatarUploaded].filter(Boolean).length;

    const handleDismiss = useCallback(async () => {
      if (!user) return;
      setDismissing(true);

      const { error } = await supabase
        .from("profiles")
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq("id", user.id);

      if (error) {
        console.error("Failed to dismiss onboarding:", error.message);
        setDismissing(false);
        return;
      }

      // Log activity (non-blocking, don't fail dismiss on log error)
      const { error: logError } = await supabase.rpc("log_activity", {
        p_user_id: user.id,
        p_actor_id: user.id,
        p_category: "onboarding",
        p_action: "dismissed",
        p_description: "User dismissed onboarding checklist",
        p_target_type: "profile",
        p_metadata: {},
        p_ip_address: null,
      });

      if (logError) {
        console.error("Failed to log onboarding dismiss activity:", logError.message);
      }

      await refreshProfile();
      setDismissing(false);

      if (ref && "current" in ref && ref.current) {
        ref.current.close();
      }
    }, [user, ref, refreshProfile]);

    const checklist = [
      {
        label: "Verify your email",
        done: emailVerified,
        onPress: null,
      },
      {
        label: "Upload a profile photo",
        done: avatarUploaded,
        onPress: () => {
          if (ref && "current" in ref && ref.current) {
            ref.current.close();
          }
          router.push("/(app)/(tabs)/you/edit-profile");
        },
      },
    ];

    return (
      <BottomSheet
        ref={ref}
        index={0}
        snapPoints={snapPoints}
        enablePanDownToClose={false}
        backgroundStyle={{
          backgroundColor: isDark ? "#1c1c1e" : "#ffffff",
        }}
        handleIndicatorStyle={{
          backgroundColor: isDark ? "#636366" : "#d1d5db",
        }}
      >
        <BottomSheetView style={{ flex: 1, paddingHorizontal: 24, paddingTop: 8 }}>
          <Text
            style={{
              fontSize: 22,
              fontWeight: "700",
              color: isDark ? "#f5f5f5" : "#111",
              marginBottom: 4,
            }}
          >
            Welcome to {APP_NAME}!
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: isDark ? "#8e8e93" : "#6b7280",
              marginBottom: 20,
            }}
          >
            Here are a few things to get you started.
          </Text>

          {checklist.map((item) => (
            <Pressable
              key={item.label}
              onPress={item.done ? undefined : (item.onPress ?? undefined)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 14,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: isDark ? "#3a3a3c" : "#e5e7eb",
                marginBottom: 10,
                opacity: item.done ? 0.6 : 1,
              }}
            >
              <Ionicons
                name={item.done ? "checkmark-circle" : "ellipse-outline"}
                size={22}
                color={item.done ? "#22c55e" : isDark ? "#8e8e93" : "#9ca3af"}
              />
              <Text
                style={{
                  fontSize: 15,
                  color: isDark ? "#f5f5f5" : "#111",
                  textDecorationLine: item.done ? "line-through" : "none",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}

          <Text
            style={{
              fontSize: 12,
              color: isDark ? "#8e8e93" : "#9ca3af",
              marginTop: 4,
              marginBottom: 16,
            }}
          >
            {completedCount}/{checklist.length} complete
          </Text>

          <Pressable
            onPress={handleDismiss}
            disabled={dismissing}
            style={{
              backgroundColor: isDark ? "#0a84ff" : "#111",
              borderRadius: 10,
              paddingVertical: 14,
              alignItems: "center",
              opacity: dismissing ? 0.6 : 1,
            }}
          >
            {dismissing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>
                Got it
              </Text>
            )}
          </Pressable>
        </BottomSheetView>
      </BottomSheet>
    );
  }
);
