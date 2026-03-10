"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";

interface FeatureSettingsFormProps {
  settings: {
    allow_signups: boolean;
    enable_notifications: boolean;
    enable_avatars: boolean;
    require_email_verification: boolean;
    enable_cookie_consent: boolean;
    enable_onboarding: boolean;
    feedback_enabled: boolean;
    blog_enabled: boolean;
  };
  searchQuery?: string;
}

const featureOptions = [
  {
    key: "allow_signups" as const,
    label: "Allow new signups",
    description: "When disabled, new users cannot create accounts.",
  },
  {
    key: "enable_notifications" as const,
    label: "Email notifications",
    description: "Send email notifications to users for important events.",
  },
  {
    key: "enable_avatars" as const,
    label: "User avatars",
    description: "Allow users to upload profile pictures.",
  },
  {
    key: "require_email_verification" as const,
    label: "Require email verification",
    description: "New users must verify their email before accessing the app.",
  },
  {
    key: "enable_cookie_consent" as const,
    label: "Cookie consent banner",
    description:
      "Show a cookie consent banner on marketing pages. Enable when using analytics or third-party tracking.",
  },
  {
    key: "enable_onboarding" as const,
    label: "Onboarding checklist",
    description:
      "Show a welcome checklist to new users on their first visit.",
  },
  {
    key: "feedback_enabled" as const,
    label: "Support & feedback",
    description:
      "Allow users to submit support tickets and feedback.",
  },
  {
    key: "blog_enabled" as const,
    label: "Blog",
    description: "Enable the public blog and admin blog management.",
  },
];

export function FeatureSettingsForm({
  settings,
  searchQuery,
}: FeatureSettingsFormProps) {
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState<string | null>(null);

  const filteredOptions = searchQuery
    ? featureOptions.filter((option) => {
        const q = searchQuery.toLowerCase();
        return (
          option.label.toLowerCase().includes(q) ||
          option.description.toLowerCase().includes(q)
        );
      })
    : featureOptions;

  async function handleToggle(key: keyof typeof values) {
    const updated = { ...values, [key]: !values[key] };
    setValues(updated);
    setSaving(key);

    const result = await updateAppSettings({ [key]: updated[key] });

    if (result.error) {
      toast.error(result.error);
      setValues(values); // Revert on error
    } else {
      toast.success("Setting updated");
    }

    setSaving(null);
  }

  if (filteredOptions.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="hidden md:block">Features</CardTitle>
        <CardDescription>
          Toggle application features on or off.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {filteredOptions.map((option) => (
            <div
              key={option.key}
              className="flex items-center justify-between gap-4"
            >
              <div className="space-y-0.5">
                <Label htmlFor={option.key}>{option.label}</Label>
                <p className="text-xs text-muted-foreground">
                  {option.description}
                </p>
              </div>
              <Switch
                id={option.key}
                checked={values[option.key]}
                onCheckedChange={() => handleToggle(option.key)}
                disabled={saving === option.key}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
