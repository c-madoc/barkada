"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FeatureSettingsForm } from "./feature-settings-form";
import { InviteSettingsForm } from "@/features/invites/components/invite-settings-form";

interface FeatureSettingsContainerProps {
  featureSettings: {
    allow_signups: boolean;
    enable_notifications: boolean;
    enable_avatars: boolean;
    require_email_verification: boolean;
    enable_cookie_consent: boolean;
    enable_onboarding: boolean;
    feedback_enabled: boolean;
    blog_enabled: boolean;
  };
  allSettings: Record<string, unknown>;
}

export function FeatureSettingsContainer({
  featureSettings,
  allSettings,
}: FeatureSettingsContainerProps) {
  const [search, setSearch] = useState("");

  const query = search.trim() || undefined;

  return (
    <div className="space-y-6">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          placeholder="Search settings..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <FeatureSettingsForm
          settings={featureSettings}
          searchQuery={query}
        />
        <InviteSettingsForm
          settings={allSettings}
          searchQuery={query}
        />
      </div>
    </div>
  );
}
