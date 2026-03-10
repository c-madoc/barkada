import { useState } from "react";
import { View, Text, Pressable, Alert } from "react-native";
import { useRouter } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import type { FeedbackCategory, FeedbackPriority } from "@procraft/shared";

const categoryOptions: { value: FeedbackCategory; label: string }[] = [
  { value: "bug_report", label: "Bug Report" },
  { value: "feature_request", label: "Feature Request" },
  { value: "question", label: "Question" },
  { value: "account_issue", label: "Account Issue" },
];

const priorityOptions: { value: FeedbackPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export default function FeedbackNewScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [category, setCategory] = useState<FeedbackCategory>("question");
  const [priority, setPriority] = useState<FeedbackPriority>("low");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!user) return;
    if (!subject.trim()) {
      Alert.alert("Error", "Please enter a subject.");
      return;
    }
    if (!body.trim()) {
      Alert.alert("Error", "Please enter a description.");
      return;
    }

    setSubmitting(true);

    const { error } = await supabase
      .from("feedback_tickets")
      .insert({
        user_id: user.id,
        category,
        priority,
        subject: subject.trim(),
        body: body.trim(),
      })
      .select("id")
      .single();

    setSubmitting(false);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    Alert.alert("Success", "Your ticket has been submitted.");
    router.back();
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="New Ticket" />
      <View className="px-6 py-6 gap-6">
        {/* Category Picker */}
        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Category</Text>
          <View className="flex-row flex-wrap gap-2">
            {categoryOptions.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => setCategory(opt.value)}
                className={`rounded-full px-4 py-2 active:opacity-80 ${
                  category === opt.value ? "bg-primary" : "bg-muted"
                }`}
              >
                <Text
                  className={`text-sm font-medium ${
                    category === opt.value
                      ? "text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Priority Picker */}
        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">Priority</Text>
          <View className="flex-row flex-wrap gap-2">
            {priorityOptions.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => setPriority(opt.value)}
                className={`rounded-full px-4 py-2 active:opacity-80 ${
                  priority === opt.value ? "bg-primary" : "bg-muted"
                }`}
              >
                <Text
                  className={`text-sm font-medium ${
                    priority === opt.value
                      ? "text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Subject */}
        <Input
          label="Subject"
          placeholder="Brief summary of your issue"
          value={subject}
          onChangeText={setSubject}
        />

        {/* Description */}
        <Input
          label="Description"
          placeholder="Describe your issue in detail..."
          value={body}
          onChangeText={setBody}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          style={{ minHeight: 140 }}
        />

        {/* Submit */}
        <Button onPress={handleSubmit} loading={submitting}>
          {submitting ? "Submitting..." : "Submit Ticket"}
        </Button>
      </View>
    </ScreenLayout>
  );
}
