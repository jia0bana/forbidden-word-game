import { listSubmissions } from "@/lib/game";

export const dynamic = "force-dynamic";

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export async function GET() {
  const rows = await listSubmissions();
  const lines = [
    ["時間", "暱稱", "注音", "小提示", "正確答案", "已猜完", "排除抽獎", "測試"].map(csvCell).join(","),
    ...rows.map((row) =>
      [
        row.created_at,
        row.nickname,
        row.zhuyin,
        row.hint,
        row.correct_answer,
        row.done ? "是" : "否",
        row.excluded_from_draw ? "是" : "否",
        row.is_test ? "是" : "否",
      ]
        .map((cell) => csvCell(String(cell)))
        .join(","),
    ),
  ];
  return new Response(`\uFEFF${lines.join("\n")}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="zhuyin-gifts.csv"',
      "cache-control": "private, no-store",
    },
  });
}
