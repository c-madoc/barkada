"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AttachmentUpload } from "./attachment-upload";
import { createTicket } from "@/features/feedback/actions";
import { toast } from "sonner";

interface InlineTicketFormProps {
  onCreated: () => void;
  onCancel: () => void;
}

export function InlineTicketForm({ onCreated, onCancel }: InlineTicketFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    for (const file of files) {
      formData.append("files", file);
    }

    startTransition(async () => {
      const result = await createTicket(formData);
      if (result?.success) {
        toast.success("Ticket submitted successfully!");
        onCreated();
      } else if (result?.error) {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Submit a Ticket</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Describe your issue and we&apos;ll get back to you as soon as possible.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="inline-category">Category</Label>
            <Select name="category" required>
              <SelectTrigger id="inline-category">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bug_report">Bug Report</SelectItem>
                <SelectItem value="feature_request">Feature Request</SelectItem>
                <SelectItem value="question">Question</SelectItem>
                <SelectItem value="account_issue">Account Issue</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="inline-priority">Priority</Label>
            <Select name="priority" defaultValue="low">
              <SelectTrigger id="inline-priority">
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
          <Label htmlFor="inline-subject">Subject</Label>
          <Input
            id="inline-subject"
            name="subject"
            placeholder="Brief summary of your issue"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="inline-body">Description</Label>
          <textarea
            id="inline-body"
            name="body"
            placeholder="Provide as much detail as possible..."
            rows={6}
            required
            className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
          />
        </div>

        <div className="space-y-2">
          <Label>Attachments (optional)</Label>
          <AttachmentUpload files={files} onChange={setFiles} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Submitting..." : "Submit Ticket"}
          </Button>
        </div>
      </form>
    </div>
  );
}
