"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AttachmentUpload } from "@/features/feedback/components/attachment-upload";
import { createTicket } from "@/features/feedback/actions";
import { toast } from "sonner";

export function TicketForm() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);

  const [state, formAction, pending] = useActionState(
    async (
      _prev: { error?: string; success?: boolean; id?: string } | null,
      formData: FormData
    ) => {
      // Append files to FormData
      for (const file of files) {
        formData.append("files", file);
      }
      const result = await createTicket(formData);
      return result;
    },
    null
  );

  useEffect(() => {
    if (state?.success) {
      toast.success("Ticket submitted successfully!");
      router.push("/dashboard/support");
    } else if (state?.error) {
      toast.error(state.error);
    }
  }, [state, router]);

  return (
    <div className="max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>Submit a Ticket</CardTitle>
          <CardDescription>
            Describe your issue and we&apos;ll get back to you as soon as
            possible.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select name="category" required>
                  <SelectTrigger id="category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bug_report">Bug Report</SelectItem>
                    <SelectItem value="feature_request">
                      Feature Request
                    </SelectItem>
                    <SelectItem value="question">Question</SelectItem>
                    <SelectItem value="account_issue">Account Issue</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="priority">Priority</Label>
                <Select name="priority" defaultValue="low">
                  <SelectTrigger id="priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="subject">Subject</Label>
              <Input
                id="subject"
                name="subject"
                placeholder="Brief summary of your issue"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="body">Description</Label>
              <Textarea
                id="body"
                name="body"
                placeholder="Provide as much detail as possible..."
                rows={6}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Attachments (optional)</Label>
              <AttachmentUpload files={files} onChange={setFiles} />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? "Submitting..." : "Submit Ticket"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
