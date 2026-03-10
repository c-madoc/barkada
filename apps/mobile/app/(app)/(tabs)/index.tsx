import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useAuth } from "@/providers/auth-provider";
import BottomSheet from "@gorhom/bottom-sheet";
import { OnboardingSheet } from "@/components/onboarding-sheet";
import { supabase } from "@/lib/supabase";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";

export default function HomeScreen() {
  const { profile } = useAuth();
  const displayName = profile?.first_name || "there";
  const sheetRef = useRef<BottomSheet>(null);
  const [onboardingEnabled, setOnboardingEnabled] = useState(true);

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "enable_onboarding")
      .single()
      .then(({ data }) => {
        if (data) {
          setOnboardingEnabled(data.value === true);
        }
      });
  }, []);

  const showOnboarding =
    onboardingEnabled && profile && !profile.onboarding_completed_at;

  return (
    <ScreenLayout>
      <PageHeader title="Home" subtitle={`Welcome, ${displayName}`} />
      <View className="flex-1 px-6 gap-6">
        {/* Content will go here as features are added */}
      </View>
      {showOnboarding && <OnboardingSheet ref={sheetRef} />}
    </ScreenLayout>
  );
}
