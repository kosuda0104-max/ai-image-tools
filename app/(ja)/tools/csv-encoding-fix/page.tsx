import CsvEncodingFixTool from "@/src/components/CsvEncodingFixTool";
import { createToolMetadata } from "@/src/lib/tool-metadata";

export const metadata = createToolMetadata({
  locale: "ja",
  slug: "csv-encoding-fix",
  jaTitle: "ExcelのCSV文字化けを修正｜UTF-8変換【無料・登録不要】",
  jaDescription:
    "ExcelでCSVの日本語が文字化けしたら、元のShift-JIS・UTF-8・UTF-16などを指定してUTF-8 BOM付きCSVに変換。プレビューで確認でき、登録もファイルのアップロードも不要です。",
  enTitle: "Fix CSV Encoding Online - Shift-JIS to UTF-8 CSV",
  enDescription:
    "Fix garbled CSV text by reading Shift-JIS, UTF-16, or UTF-8 and exporting an Excel-friendly UTF-8 CSV with BOM. Runs in your browser.",
});

export default function Page() {
  return <CsvEncodingFixTool locale="ja" />;
}
