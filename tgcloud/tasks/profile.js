import { api } from "sdk";
export default async function () {
  await api.setMyShortDescription({
    short_description:
      "Orders.Dot | Split income, track fees and settle up with your team",
  });
  await api.setMyDescription({
    description:
      "Split net earnings, track fees in multiple currencies and see who is owed what. Tap Start to begin. Payments happen outside the bot.",
  });
  await api.setMyCommands({
    commands: Object.entries({
      start: "Start and help",
      calc: "Quick split",
      fx: "Currency exchange",
      members: "List members",
      new: "Create a quick order",
      done: "Mark delivered",
      orders: "Orders",
      balance: "Balances",
      pay: "Preview payout",
      add: "Log contribution",
      privacy: "Privacy",
      delete: "Request deletion",
    }).map(([command, description]) => ({ command, description })),
  });
}
