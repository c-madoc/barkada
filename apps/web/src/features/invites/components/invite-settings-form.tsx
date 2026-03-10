"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";

const inviteSettingItems = [
  {
    key: "invites_enabled",
    label: "Enable user invites",
    description: "When disabled, users cannot send invitations.",
  },
  {
    key: "invite_expiry_days",
    label: "Invite expiry (days)",
    description: "How many days before an invite link expires.",
  },
  {
    key: "invite_limit_count",
    label: "Invite limit",
    description: "Max invites a user can send per period.",
  },
  {
    key: "invite_limit_period_days",
    label: "Limit period (days)",
    description: "The rolling window for the invite limit.",
  },
];

interface InviteSettingsFormProps {
  settings: Record<string, unknown>;
  searchQuery?: string;
}

export function InviteSettingsForm({
  settings,
  searchQuery,
}: InviteSettingsFormProps) {
  const [invitesEnabled, setInvitesEnabled] = useState(
    settings.invites_enabled as boolean
  );
  const [expiryDays, setExpiryDays] = useState(
    settings.invite_expiry_days as number
  );
  const [limitCount, setLimitCount] = useState(
    settings.invite_limit_count as number
  );
  const [limitPeriodDays, setLimitPeriodDays] = useState(
    settings.invite_limit_period_days as number
  );
  const [saving, setSaving] = useState<string | null>(null);

  async function handleUpdate(key: string, value: unknown) {
    setSaving(key);
    const result = await updateAppSettings({ [key]: value });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Setting updated");
    }
    setSaving(null);
  }

  async function handleToggleInvites() {
    const newValue = !invitesEnabled;
    setInvitesEnabled(newValue);
    const result = await updateAppSettings({ invites_enabled: newValue });
    if (result.error) {
      toast.error(result.error);
      setInvitesEnabled(!newValue); // Revert on error
    } else {
      toast.success("Setting updated");
    }
  }

  function handleNumberBlur(
    key: string,
    value: number,
    setter: (v: number) => void,
    original: number
  ) {
    const parsed = Math.max(1, Math.floor(value));
    setter(parsed);
    if (parsed !== original) {
      handleUpdate(key, parsed);
    }
  }

  const visibleKeys = new Set(
    searchQuery
      ? inviteSettingItems
          .filter((item) => {
            const q = searchQuery.toLowerCase();
            return (
              item.label.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q)
            );
          })
          .map((item) => item.key)
      : inviteSettingItems.map((item) => item.key)
  );

  if (visibleKeys.size === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite settings</CardTitle>
        <CardDescription>
          Control how invitations work across the platform.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {visibleKeys.has("invites_enabled") && (
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="invites_enabled">Enable user invites</Label>
                <p className="text-xs text-muted-foreground">
                  When disabled, users cannot send invitations.
                </p>
              </div>
              <Switch
                id="invites_enabled"
                checked={invitesEnabled}
                onCheckedChange={handleToggleInvites}
                disabled={saving === "invites_enabled"}
              />
            </div>
          )}

          {visibleKeys.has("invite_expiry_days") && (
            <div className="space-y-2">
              <Label htmlFor="invite_expiry_days">Invite expiry (days)</Label>
              <p className="text-xs text-muted-foreground">
                How many days before an invite link expires.
              </p>
              <Input
                id="invite_expiry_days"
                type="number"
                min={1}
                value={expiryDays}
                onChange={(e) => setExpiryDays(Number(e.target.value))}
                onBlur={() =>
                  handleNumberBlur(
                    "invite_expiry_days",
                    expiryDays,
                    setExpiryDays,
                    settings.invite_expiry_days as number
                  )
                }
                disabled={saving === "invite_expiry_days"}
                className="w-24"
              />
            </div>
          )}

          {visibleKeys.has("invite_limit_count") && (
            <div className="space-y-2">
              <Label htmlFor="invite_limit_count">Invite limit</Label>
              <p className="text-xs text-muted-foreground">
                Max invites a user can send per period.
              </p>
              <Input
                id="invite_limit_count"
                type="number"
                min={1}
                value={limitCount}
                onChange={(e) => setLimitCount(Number(e.target.value))}
                onBlur={() =>
                  handleNumberBlur(
                    "invite_limit_count",
                    limitCount,
                    setLimitCount,
                    settings.invite_limit_count as number
                  )
                }
                disabled={saving === "invite_limit_count"}
                className="w-24"
              />
            </div>
          )}

          {visibleKeys.has("invite_limit_period_days") && (
            <div className="space-y-2">
              <Label htmlFor="invite_limit_period_days">
                Limit period (days)
              </Label>
              <p className="text-xs text-muted-foreground">
                The rolling window for the invite limit.
              </p>
              <Input
                id="invite_limit_period_days"
                type="number"
                min={1}
                value={limitPeriodDays}
                onChange={(e) => setLimitPeriodDays(Number(e.target.value))}
                onBlur={() =>
                  handleNumberBlur(
                    "invite_limit_period_days",
                    limitPeriodDays,
                    setLimitPeriodDays,
                    settings.invite_limit_period_days as number
                  )
                }
                disabled={saving === "invite_limit_period_days"}
                className="w-24"
              />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
