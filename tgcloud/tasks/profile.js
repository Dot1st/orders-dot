import { api } from "sdk";
export default async function () {
  await api.setMyShortDescription({
    short_description:
      "Orders.Dot | Split income, track fees and settle up with your team",
  });
  const description =
    "Split team earnings, account for fees, and track what each person is owed across currencies. Record payments here after you send them.";
  for (const language_code of ["", "en", "fa"]) {
    await api.setMyDescription({ description, language_code });
  }
  await api.setMyCommands({
    commands: Object.entries({
      start: "Split an order",
      help: "All commands",
      run: "Millions, price per million, people",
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
