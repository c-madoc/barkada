import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth, tasks } from "@trigger.dev/sdk";
import type { AITaskPayload } from "@procraft/shared";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = authHeader.slice(7);
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { model, messages, temperature, maxTokens, systemPrompt, stream } =
    body;

  if (!model || !messages) {
    return NextResponse.json(
      { error: "model and messages are required" },
      { status: 400 }
    );
  }

  const taskPayload: AITaskPayload = {
    model,
    messages,
    temperature,
    maxTokens,
    systemPrompt,
    userId: user.id,
  };

  const taskId = stream !== false ? "ai-stream" : "ai-complete";
  const handle = await tasks.trigger(taskId, taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "1h",
  });

  return NextResponse.json({
    runId: handle.id,
    publicAccessToken: publicToken,
  });
}
