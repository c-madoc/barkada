"use client";

import { useRef, useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile } from "@/features/settings/actions";
import { toast } from "sonner";
import { useProfile } from "@/hooks/use-profile";

interface ProfileFormProps {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export function ProfileForm({
  userId,
  email,
  firstName,
  lastName,
  avatarUrl,
}: ProfileFormProps) {
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [pending, setPending] = useState(false);
  const [currentFirstName, setCurrentFirstName] = useState(firstName);
  const [currentLastName, setCurrentLastName] = useState(lastName);
  const [savedFirstName, setSavedFirstName] = useState(firstName);
  const [savedLastName, setSavedLastName] = useState(lastName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDirty =
    currentFirstName !== savedFirstName ||
    currentLastName !== savedLastName ||
    selectedFile !== null;

  // Real-time profile sync — update form when DB changes externally
  const profile = useProfile(userId);
  const isDirtyRef = useRef(false);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    if (!profile.loaded) return;

    // Only sync form fields when there are no unsaved local edits
    if (!isDirtyRef.current) {
      setCurrentFirstName(profile.firstName);
      setCurrentLastName(profile.lastName);
      setSavedFirstName(profile.firstName);
      setSavedLastName(profile.lastName);
      setPreview(profile.avatarUrl);
    }
  }, [profile.firstName, profile.lastName, profile.avatarUrl, profile.loaded]);

  const initials =
    [currentFirstName, currentLastName]
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U";

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Avatar must be a PNG, JPEG, or WebP image");
      e.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Avatar must be less than 2MB");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);

    const formData = new FormData(e.currentTarget);
    if (selectedFile) {
      formData.set("avatar", selectedFile);
    }

    const result = await updateProfile(formData);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Profile updated");
      setSavedFirstName(currentFirstName);
      setSavedLastName(currentLastName);
      setSelectedFile(null);
    }

    setPending(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="hidden md:block">Profile</CardTitle>
        <CardDescription>Your personal information.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <Avatar className="size-16">
              {preview && <AvatarImage src={preview} alt="Avatar" />}
              <AvatarFallback className="text-lg">{initials}</AvatarFallback>
            </Avatar>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Change avatar
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">
                PNG, JPEG, or WebP. Max 2MB.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                name="avatar"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Name fields */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="first_name">First name</Label>
              <Input
                id="first_name"
                name="first_name"
                value={currentFirstName}
                onChange={(e) => setCurrentFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last name</Label>
              <Input
                id="last_name"
                name="last_name"
                value={currentLastName}
                onChange={(e) => setCurrentLastName(e.target.value)}
              />
            </div>
          </div>

          {/* Email (read-only) */}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={email} disabled />
            <p className="text-xs text-muted-foreground">
              Contact support to change your email address.
            </p>
          </div>

          {/* Submit */}
          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty || pending}>
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
