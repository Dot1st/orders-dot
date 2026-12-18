import { EndpointError, api } from "sdk";
import { service } from "../lib/service.js";
import { storage } from "../lib/store.js";
import { rates } from "../lib/rates.js";
export default async function (input, ctx) {
  try {
    if (input.type === "rate") return await rates(input.from, input.to);
    let result = await service(await storage(), ctx.initData.user.id, input);
    if (input.type === "get") result.bot = (await api.getMe()).username;
    return result;
  } catch (e) {
    throw new EndpointError(
      /^[آ-ی]/.test(e.message)
        ? e.message
        : "درخواست ثبت نشد. حساب را تازه کن.",
    );
  }
}
