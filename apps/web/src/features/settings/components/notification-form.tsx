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
import { updateNotificationPreferences } from "@/features/settings/actions";
import { toast } from "sonner";

interface NotificationPreferences {
  product_updates: boolean;
  marketing: boolean;
  security_alerts: boolean;
}

interface NotificationFormProps {
  preferences: NotificationPreferences;
}

const notificationOptions = [
  {
    key: "product_updates" as const,
    label: "Product updates",
    description: "New version releases, features, and improvements from the changelog.",
    disabled: false,
  },
  {
    key: "marketing" as const,
    label: "Marketing",
    description: "Newsletters, promotions, and special offers.",
    disabled: false,
  },
  {
    key: "security_alerts" as const,
    label: "Security alerts",
    description: "Sign-in from new devices and password changes.",
    disabled: true, // Always on
  },
];

export function NotificationForm({ preferences }: NotificationFormProps) {
  const [prefs, setPrefs] = useState(preferences);
  const [saving, setSaving] = useState<string | null>(null);

  async function handleToggle(key: keyof NotificationPreferences) {
    if (key === "security_alerts") return;

    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    setSaving(key);

    const formData = new FormData();
    formData.set("product_updates", String(updated.product_updates));
    formData.set("marketing", String(updated.marketing));

    const result = await updateNotificationPreferences(formData);

    if (result.error) {
      toast.error(result.error);
      setPrefs(prefs); // Revert on error
    } else {
      toast.success("Preferences updated");
    }

    setSaving(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="hidden md:block">Notifications</CardTitle>
        <CardDescription>
          Choose which emails you want to receive.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {notificationOptions.map((option) => (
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
                checked={prefs[option.key]}
                onCheckedChange={() => handleToggle(option.key)}
                disabled={option.disabled || saving === option.key}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
