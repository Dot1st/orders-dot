import { api } from "sdk";
import { chat } from "../lib/chat.js";
import { storage } from "../lib/store.js";
export default async function (message, ctx) {
  if (message.chat.type !== "private" || !message.text || message.from?.is_bot)
    return;
  await chat(
    api,
    await storage(),
    message.from,
    message.text.trim(),
    "msg" + ctx.update.update_id,
    (await api.getMe()).username,
  );
}
