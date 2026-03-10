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
import { Button } from "@/components/ui/button";
import { updateAppSettings } from "@/features/admin/actions";
import { toast } from "sonner";

interface BrandingSettingsFormProps {
  settings: {
    logo_url: string;
    primary_color: string;
    footer_text: string;
  };
}

export function BrandingSettingsForm({ settings }: BrandingSettingsFormProps) {
  const [values, setValues] = useState(settings);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const result = await updateAppSettings({
      logo_url: values.logo_url,
      primary_color: values.primary_color,
      footer_text: values.footer_text,
    });

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Branding updated");
    }

    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="hidden md:block">Branding</CardTitle>
          <CardDescription>
            Customize the look and feel of your app.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="logo_url">Logo URL</Label>
              <Input
                id="logo_url"
                type="url"
                value={values.logo_url}
                onChange={(e) =>
                  setValues({ ...values, logo_url: e.target.value })
                }
                placeholder="https://example.com/logo.png"
              />
              <p className="text-xs text-muted-foreground">
                URL to your app logo. Leave blank to use the default.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="primary_color">Primary color</Label>
              <div className="flex items-center gap-3">
                <Input
                  id="primary_color"
                  type="text"
                  value={values.primary_color}
                  onChange={(e) =>
                    setValues({ ...values, primary_color: e.target.value })
                  }
                  placeholder="#000000"
                  className="flex-1"
                />
                {values.primary_color && (
                  <div
                    className="size-10 rounded-md border shrink-0"
                    style={{ backgroundColor: values.primary_color }}
                  />
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Hex color code. Leave blank to use the theme default.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="footer_text">Footer text</Label>
              <Input
                id="footer_text"
                value={values.footer_text}
                onChange={(e) =>
                  setValues({ ...values, footer_text: e.target.value })
                }
                placeholder="© 2026 Your Company"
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
