import { tasks } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "");

  if (!token || token !== process.env.PUSH_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { notification_id, user_id } = body;

  if (!notification_id || !user_id) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  try {
    await tasks.trigger("send-push-notification", {
      notification_id,
      user_id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to trigger push notification:", error);
    return NextResponse.json(
      { error: "Failed to trigger" },
      { status: 500 }
    );
  }
}
