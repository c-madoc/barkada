import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { MfaSetupCard } from "@/components/mfa/mfa-setup-card";

export default function SecurityScreen() {
  return (
    <ScreenLayout>
      <ScreenHeader title="Security" />
      <MfaSetupCard />
    </ScreenLayout>
  );
}
