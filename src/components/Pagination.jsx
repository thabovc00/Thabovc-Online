// ตัวแบ่งหน้า ใช้ร่วมกันทั้งรายการวิชาและแดชบอร์ดข้อสอบ
// ใช้: <Pagination page={page} total={list.length} pageSize={8} onChange={setPage} />

const buildPages = (current, count, compact = false) => {
  if (compact && count > 5) {
    const keep = [...new Set([1, current - 1, current, current + 1, count])]
      .filter((n) => n >= 1 && n <= count)
      .sort((a, b) => a - b);
    const out = [];
    keep.forEach((n, i) => {
      if (i > 0 && n - keep[i - 1] > 1) out.push("…");
      out.push(n);
    });
    return out;
  }
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);

  const keep = new Set([1, 2, count - 1, count, current - 1, current, current + 1]);
  if (current <= 3) [3, 4].forEach((n) => keep.add(n));
  if (current >= count - 2) [count - 2, count - 3].forEach((n) => keep.add(n));

  const sorted = [...keep].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
};

export default function Pagination({
  page,
  total,
  pageSize,
  onChange,
  accent = "#16a34a",
  compact = false, // มือถือ: ปุ่มเล็กลง ใช้ลูกศรแทนข้อความ
}) {
  if (total <= pageSize) return null;

  const pageCount = Math.ceil(total / pageSize);
  const current = Math.min(Math.max(1, page), pageCount);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);

  const go = (n) => {
    if (n < 1 || n > pageCount || n === current) return;
    onChange(n);
  };

  const baseBtn = {
    minWidth: compact ? 36 : 34,
    height: compact ? 38 : 34,
    padding: compact ? "0 8px" : "0 10px",
    borderRadius: 8,
    border: "1px solid #e2e8f0",
    background: "#fff",
    color: "#475569",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  };
  const disabledBtn = { opacity: 0.45, cursor: "not-allowed" };

  return (
    <nav
      aria-label="แบ่งหน้า"
      style={{
        display: "flex",
        justifyContent: compact ? "center" : "space-between",
        alignItems: "center",
        gap: 12,
        flexWrap: "wrap",
        marginTop: 16,
      }}
    >
      <span style={{ fontSize: 12, color: "#64748b" }}>
        แสดง {from}–{to} จาก {total} รายการ
      </span>

      <div style={{ display: "flex", gap: compact ? 4 : 6, flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
        <button
          type="button"
          onClick={() => go(current - 1)}
          disabled={current === 1}
          style={{ ...baseBtn, ...(current === 1 ? disabledBtn : {}) }}
        >
          {compact ? "‹" : "‹ ก่อนหน้า"}
        </button>

        {buildPages(current, pageCount, compact).map((p, i) =>
          p === "…" ? (
            <span key={`gap-${i}`} style={{ color: "#94a3b8", padding: "0 2px" }}>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => go(p)}
              aria-current={p === current ? "page" : undefined}
              style={{
                ...baseBtn,
                ...(p === current
                  ? { background: accent, borderColor: accent, color: "#fff" }
                  : {}),
              }}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => go(current + 1)}
          disabled={current === pageCount}
          style={{ ...baseBtn, ...(current === pageCount ? disabledBtn : {}) }}
        >
          {compact ? "›" : "ถัดไป ›"}
        </button>
      </div>
    </nav>
  );
}