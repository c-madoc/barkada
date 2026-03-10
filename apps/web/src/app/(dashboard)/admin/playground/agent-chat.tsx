"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Send, RotateCcw, Bot, Loader2, PanelLeftClose, PanelLeft } from "lucide-react";
import { AI_MODELS } from "@procraft/shared";
import type { AgentConversation } from "@procraft/shared";
import { useChat } from "@/features/ai/use-chat";
import { ChatMessages } from "@/features/ai/components/chat-messages";
import { ContextWindowPanel } from "@/features/ai/components/context-window-panel";
import { ConversationSidebar } from "./conversation-sidebar";

interface AgentChatProps {
  initialConversations: AgentConversation[];
}

export function AgentChat({ initialConversations }: AgentChatProps) {
  const [input, setInput] = useState("");
  const [model, setModel] = useState("claude-sonnet-4-6");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const chat = useChat({
    model,
    tools: "admin",
    initialConversations,
  });

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || chat.isRunning) return;
    setInput("");
    await chat.send(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const agentEmptyState = (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <div className="text-center">
        <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
        <p className="text-lg font-medium">AI Agent</p>
        <p className="text-sm">
          Send a message to start. The agent can query and modify the database.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-12rem)]">
      {/* Sidebar */}
      {sidebarOpen && (
        <div className="w-64 border-r pr-4 mr-4 overflow-y-auto shrink-0 hidden lg:block">
          <ConversationSidebar
            conversations={chat.conversations}
            activeId={chat.activeConversationId}
            onSelect={chat.selectConversation}
            onDelete={chat.deleteConversation}
          />
        </div>
      )}

      {/* Main chat area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Toolbar */}
        <div className="flex items-center gap-2 border-b pb-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden lg:flex"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeft className="h-4 w-4" />
            )}
          </Button>

          <Select value={model} onValueChange={setModel} disabled={chat.isRunning}>
            <SelectTrigger className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(AI_MODELS).map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={chat.newChat}>
            <RotateCcw className="mr-2 h-4 w-4" />
            New Chat
          </Button>

          <ContextWindowPanel
            conversationId={chat.activeConversationId}
            model={model}
            tools="admin"
          />
        </div>

        {/* Messages */}
        <ChatMessages
          messages={chat.messages}
          isRunning={chat.isRunning}
          onApprove={chat.approve}
          onDeny={chat.deny}
          onStop={chat.stop}
          emptyState={agentEmptyState}
        />

        {/* Input */}
        <div className="border-t pt-4">
          <div className="flex gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask the agent to do something... (Enter to send)"
              className="min-h-[44px] max-h-[200px] resize-none"
              rows={1}
              disabled={chat.isRunning}
            />
            <Button
              onClick={handleSubmit}
              disabled={!input.trim() || chat.isRunning}
              size="icon"
              className="h-[44px] w-[44px] shrink-0"
            >
              {chat.isRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Error */}
        {chat.error && (
          <div className="text-sm text-destructive px-1 pt-2">
            Error: {chat.error}
          </div>
        )}
      </div>
    </div>
  );
}
