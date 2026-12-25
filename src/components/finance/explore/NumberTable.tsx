import type { Words } from "./words";

/** Bản chữ của một biểu đồ: đủ mọi con số, đọc được bằng trình đọc màn hình. */
export default function NumberTable({ words, title, head, rows }: { words: Words; title?: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="fx-tb">
      <summary>{title ?? words.t("Show the numbers", "Xem bảng số")}</summary>
      <div className="fx-scroll">
        <table>
          <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}
