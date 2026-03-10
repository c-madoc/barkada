import { useState } from "react";
import { View, Text, Alert, Pressable } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { File as ExpoFile } from "expo-file-system";
import { decode } from "base64-arraybuffer";
import { Feather } from "@expo/vector-icons";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { useAuth } from "@/providers/auth-provider";
import { supabase, canonicalUrl } from "@/lib/supabase";
import { useThemeColor } from "@/hooks/use-theme-color";

export default function EditProfileScreen() {
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [saving, setSaving] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const mutedForeground = useThemeColor("mutedForeground");

  const isDirty =
    firstName !== (profile?.first_name ?? "") ||
    lastName !== (profile?.last_name ?? "") ||
    selectedImage !== null;

  async function handlePickImage() {
    const { status } =
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission required",
        "Please allow access to your photo library to change your avatar."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];

      // Validate file size (2MB)
      if (asset.fileSize && asset.fileSize > 2 * 1024 * 1024) {
        Alert.alert("File too large", "Avatar must be less than 2MB.");
        return;
      }

      setSelectedImage(asset.uri);
    }
  }

  async function uploadAvatar(): Promise<string | null> {
    if (!selectedImage || !user) return null;

    // Delete existing avatar files (clean up old extensions)
    const { data: existingFiles } = await supabase.storage
      .from("avatars")
      .list(user.id);

    if (existingFiles && existingFiles.length > 0) {
      const filesToDelete = existingFiles.map((f) => `${user.id}/${f.name}`);
      await supabase.storage.from("avatars").remove(filesToDelete);
    }

    // Read selected image as base64 (fetch doesn't work with local URIs on Android)
    const file = new ExpoFile(selectedImage);
    const base64 = await file.base64();
    const arrayBuffer = decode(base64);

    const rawExt = selectedImage.split(".").pop()?.toLowerCase() || "jpg";
    const allowedExts: Record<string, string> = {
      png: "png",
      jpg: "jpg",
      jpeg: "jpg",
      webp: "webp",
    };
    const ext = allowedExts[rawExt] || "jpg";
    const contentType = `image/${ext === "jpg" ? "jpeg" : ext}`;
    const filePath = `${user.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, arrayBuffer, { contentType, upsert: true });

    if (uploadError) {
      throw new Error("Failed to upload avatar");
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(filePath);

    // Store canonical 127.0.0.1 URL with cache-buster so all platforms
    // pick up the new image instead of serving a stale cached version.
    return `${canonicalUrl(publicUrl)}?t=${Date.now()}`;
  }

  async function handleSave() {
    if (!user) return;
    setSaving(true);

    try {
      let avatarUrl: string | undefined;

      if (selectedImage) {
        const url = await uploadAvatar();
        if (url) avatarUrl = url;
      }

      const updateData: Record<string, string> = {
        first_name: firstName,
        last_name: lastName,
      };
      if (avatarUrl) {
        updateData.avatar_url = avatarUrl;
      }

      const { error } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", user.id);

      if (error) {
        Alert.alert("Error", error.message);
        return;
      }

      await refreshProfile();
      Alert.alert("Success", "Profile updated");
      router.back();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Failed to save"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Edit Profile" />
      <View className="px-6 py-6">
        <Pressable
          className="items-center mb-6 active:opacity-80"
          onPress={handlePickImage}
        >
          <Avatar
            firstName={firstName || profile?.first_name}
            lastName={lastName || profile?.last_name}
            imageUrl={selectedImage ?? profile?.avatar_url}
            size="lg"
          />
          <View className="flex-row items-center gap-1 mt-2">
            <Feather name="camera" size={14} color={mutedForeground} />
            <Text className="text-sm text-muted-foreground">Change photo</Text>
          </View>
        </Pressable>

        <View className="gap-4">
          <Input
            label="First name"
            placeholder="First name"
            value={firstName}
            onChangeText={setFirstName}
            autoCapitalize="words"
            textContentType="givenName"
          />
          <Input
            label="Last name"
            placeholder="Last name"
            value={lastName}
            onChangeText={setLastName}
            autoCapitalize="words"
            textContentType="familyName"
          />
        </View>

        <Button
          className="mt-6"
          onPress={handleSave}
          loading={saving}
          disabled={!isDirty}
        >
          Save changes
        </Button>
      </View>
    </ScreenLayout>
  );
}
