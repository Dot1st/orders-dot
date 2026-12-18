import { api } from "sdk";
export default async function () {
  await api.setMyShortDescription({
    short_description:
      "Orders.Dot | تقسیم درآمد، محاسبهٔ کارمزد و مدیریت تسویهٔ تیمی",
  });
  await api.setMyDescription({
    description:
      "سهم هر نفر را از مبلغ خالص حساب کن، هزینه‌ها را با ارز دلخواه وارد کن و ببین چه کسی چقدر طلب دارد. برای شروع روی Start بزن. انتقال پول را خودت خارج از بات انجام می‌دهی.",
  });
  await api.setMyCommands({
    commands: Object.entries({
      start: "شروع و راهنما",
      calc: "تقسیم سریع",
      fx: "تبدیل ارز",
      members: "شناسهٔ اعضا",
      new: "ساخت سفارش سریع",
      done: "ثبت تحویل",
      orders: "سفارش‌ها",
      balance: "مانده‌ها",
      pay: "پیش‌نمایش تسویه",
      add: "ثبت آورده",
      privacy: "حریم خصوصی",
      delete: "درخواست حذف",
    }).map(([command, description]) => ({ command, description })),
  });
}
