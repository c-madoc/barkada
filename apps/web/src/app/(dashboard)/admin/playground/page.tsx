import { AgentChat } from "./agent-chat";
import { getConversations } from "@/features/ai/chat-queries";

export default async function PlaygroundPage() {
  const conversations = await getConversations();

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">AI Agent</h1>
        <p className="text-muted-foreground">
          An AI assistant that can query and modify your database.
        </p>
      </div>

      <AgentChat initialConversations={conversations} />
    </div>
  );
}
