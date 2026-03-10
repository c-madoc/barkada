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
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";
import { APP_NAME } from "@/lib/config";

interface GeneralSettingsFormProps {
  settings: {
    app_name: string;
    app_tagline: string;
    default_user_role: string;
    maintenance_mode: boolean;
  };
}

export function GeneralSettingsForm({ settings }: GeneralSettingsFormProps) {
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const result = await updateAppSettings({
      app_name: values.app_name,
      app_tagline: values.app_tagline,
      default_user_role: values.default_user_role,
      maintenance_mode: values.maintenance_mode,
    });

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Settings updated");
    }

    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="hidden md:block">General</CardTitle>
          <CardDescription>
            App identity and default configuration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="app_name">App name</Label>
              <Input
                id="app_name"
                value={values.app_name}
                onChange={(e) =>
                  setValues({ ...values, app_name: e.target.value })
                }
                placeholder={APP_NAME}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="app_tagline">Tagline</Label>
              <Input
                id="app_tagline"
                value={values.app_tagline}
                onChange={(e) =>
                  setValues({ ...values, app_tagline: e.target.value })
                }
                placeholder="A short description of your app"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="default_user_role">Default role for new users</Label>
              <Select
                value={values.default_user_role}
                onValueChange={(value) =>
                  setValues({ ...values, default_user_role: value })
                }
              >
                <SelectTrigger id="default_user_role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Role assigned to new accounts on signup.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="maintenance_mode">Maintenance mode</Label>
                <p className="text-xs text-muted-foreground">
                  Show a maintenance banner to non-admin users.
                </p>
              </div>
              <Switch
                id="maintenance_mode"
                checked={values.maintenance_mode}
                onCheckedChange={(checked) =>
                  setValues({ ...values, maintenance_mode: checked })
                }
              />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
