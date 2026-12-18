import { api } from "sdk";
import { chat } from "../lib/chat.js";
import { storage } from "../lib/store.js";
export default async function (query) {
  await api.answerCallbackQuery({ callback_query_id: query.id });
  if (
    query.message?.chat?.type !== "private" ||
    query.from.id !== query.message.chat.id ||
    !query.data
  )
    return;
  await chat(
    api,
    await storage(),
    query.from,
    "/" + query.data,
    "cb" + query.id,
    (await api.getMe()).username,
  );
}
