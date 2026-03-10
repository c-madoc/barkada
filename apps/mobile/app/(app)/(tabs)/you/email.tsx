import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function EmailScreen() {
  return (
    <ScreenLayout>
      <ScreenHeader title="Email" />
      <EmptyState
        icon="mail"
        title="Coming soon"
        description="Email settings will be available in a future update"
      />
    </ScreenLayout>
  );
}
