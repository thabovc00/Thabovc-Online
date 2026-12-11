/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";
import { esc } from "./courseEditDialog";
import Pagination from "./components/Pagination";
import {
  getExamStatus,
  useServerNow,
  formatThaiDateTime,
  toLocalInputValue,
  fromLocalInputValue,
  EXAM_STATUS_STYLE,
} from "./examStatus";

/* ───────── แดชบอร์ดจัดการข้อสอบ (กลางภาค + ปลายภาค) สำหรับครู ─────────
 * อ่าน/เขียนตาราง exam_midterm และ exam_final เดียวกับหน้า ExamMidterm / ExamFinal
 * คอลัมน์: id, branch, year, subject_name, link, is_enabled, opens_at, closes_at
 */

const PAGE_SIZE = 10;
const ACCENT = "#d97706";

const BRANCH_STRUCTURE = [
  { branch: "ช่างยนต์", years: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1", "ปวส.2"] },
  { branch: "ช่างไฟฟ้ากำลัง", years: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1"] },
  { branch: "การจัดการธุรกิจสถานพยาบาล", years: ["ปวช.1", "ปวช.2"] },
  { branch: "การบัญชี", years: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1"] },
  { branch: "เทคโนโลยีธุรกิจดิจิทัล", years: ["ปวช.1", "ปวช.2"] },
];
const ALL_YEARS = ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1", "ปวส.2"];

const EXAM_TYPES = {
  midterm: { label: "กลางภาค", table: "exam_midterm", color: "#2563eb", bg: "#eff6ff" },
  final: { label: "ปลายภาค", table: "exam_final", color: "#d97706", bg: "#fff8eb" },
};

const STATUS_BG = {
  open: "#ecfdf5",
  upcoming: "#fffbeb",
  closed: "#f1f5f9",
  disabled: "#fef2f2",
};

const STAT_CARDS = [
  { key: "all", label: "ทั้งหมด", color: "#334155" },
  { key: "open", label: "เปิดสอบอยู่", color: "#047857" },
  { key: "upcoming", label: "ยังไม่เปิด", color: "#b45309" },
  { key: "closed", label: "หมดเวลาแล้ว", color: "#64748b" },
  { key: "disabled", label: "ปิดโดยครู", color: "#b91c1c" },
];

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 12px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 13,
  background: "#fff",
  color: "#1e293b",
  outline: "none",
};

const labelStyle = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  color: "#475569",
  marginBottom: 4,
};

const smallBtn = (bg, color, border) => ({
  padding: "6px 11px",
  borderRadius: 8,
  border: `1px solid ${border}`,
  background: bg,
  color,
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
});

const rowKey = (type, id) => `${type}-${id}`;
const yearsOf = (branch) =>
  BRANCH_STRUCTURE.find((b) => b.branch === branch)?.years || ALL_YEARS;

const compareRows = (a, b) => {
  const bi = (x) => {
    const i = BRANCH_STRUCTURE.findIndex((s) => s.branch === x.branch);
    return i === -1 ? 99 : i;
  };
  const yi = (x) => {
    const i = ALL_YEARS.indexOf(x.year);
    return i === -1 ? 99 : i;
  };
  return (
    bi(a) - bi(b) ||
    yi(a) - yi(b) ||
    a._type.localeCompare(b._type) ||
    String(a.subject_name || "").localeCompare(String(b.subject_name || ""), "th")
  );
};

const EMPTY_FORM = {
  mode: "add",
  key: null,
  id: null,
  type: "midterm",
  branch: BRANCH_STRUCTURE[0].branch,
  year: BRANCH_STRUCTURE[0].years[0],
  subject: "",
  link: "",
  opensAt: "",
  closesAt: "",
};

function StatusBadge({ status }) {
  const style = EXAM_STATUS_STYLE[status.state];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: 11,
        fontWeight: 700,
        padding: "3px 9px",
        borderRadius: 999,
        background: STATUS_BG[status.state],
        color: style.color,
        whiteSpace: "nowrap",
      }}
    >
      {style.icon} {status.label}
    </span>
  );
}

function TypeChip({ type }) {
  const t = EXAM_TYPES[type];
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: 6,
        background: t.bg,
        color: t.color,
        whiteSpace: "nowrap",
      }}
    >
      {t.label}
    </span>
  );
}

// สวิตช์เปิด/ปิดการสอบ (เปิด = เขียว)
function Switch({ on, busy, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={on ? "กดเพื่อปิดการสอบทันที" : "กดเพื่อเปิดให้สอบอีกครั้ง"}
      disabled={busy}
      onClick={onClick}
      style={{
        position: "relative",
        width: 42,
        height: 24,
        borderRadius: 999,
        border: "none",
        padding: 0,
        cursor: busy ? "wait" : "pointer",
        background: on ? "#16a34a" : "#cbd5e1",
        transition: "background 0.15s",
        flexShrink: 0,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 3,
          left: on ? 21 : 3,
          width: 18,
          height: 18,
          borderRadius: "50%",
          background: "#fff",
          boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
          transition: "left 0.15s",
        }}
      />
    </button>
  );
}

export default function ExamDashboard({ isMobile = false }) {
  const now = useServerNow();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filters, setFilters] = useState({
    type: "all",
    branch: "all",
    year: "all",
    status: "all",
    q: "",
  });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [form, setForm] = useState(null); // null = ปิดฟอร์ม
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const formRef = useRef(null);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const results = await Promise.all(
        Object.entries(EXAM_TYPES).map(async ([type, meta]) => {
          const { data, error } = await supabase
            .from(meta.table)
            .select("*")
            .order("id", { ascending: true });
          if (error) throw error;
          return (data || []).map((r) => ({
            ...r,
            _type: type,
            _key: rowKey(type, r.id),
          }));
        })
      );
      setRows(results.flat());
      setLoadError("");
    } catch (err) {
      console.error("Error fetching exams:", err.message);
      setLoadError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    // รีเฟรชเงียบ ๆ ทุก 60 วินาที เผื่อมีครูท่านอื่นแก้ข้อสอบพร้อมกัน
    const id = setInterval(() => fetchAll(true), 60000);
    return () => clearInterval(id);
  }, [fetchAll]);

  // เลื่อนจอไปที่ฟอร์มเมื่อกดเพิ่ม/แก้ไข
  const formOpen = Boolean(form);
  const formKey = form?.key ?? "add";
  useEffect(() => {
    if (formOpen) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [formOpen, formKey]);

  const withStatus = useMemo(
    () => rows.map((r) => ({ ...r, _status: getExamStatus(r, now) })),
    [rows, now]
  );

  const counts = useMemo(() => {
    const c = { all: withStatus.length, open: 0, upcoming: 0, closed: 0, disabled: 0 };
    withStatus.forEach((r) => {
      c[r._status.state] += 1;
    });
    return c;
  }, [withStatus]);

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return withStatus
      .filter(
        (r) =>
          (filters.type === "all" || r._type === filters.type) &&
          (filters.branch === "all" || r.branch === filters.branch) &&
          (filters.year === "all" || r.year === filters.year) &&
          (filters.status === "all" || r._status.state === filters.status) &&
          (!q || String(r.subject_name || "").toLowerCase().includes(q))
      )
      .sort(compareRows);
  }, [withStatus, filters]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filtersActive =
    filters.type !== "all" ||
    filters.branch !== "all" ||
    filters.year !== "all" ||
    filters.status !== "all" ||
    filters.q.trim() !== "";

  const setFilter = (patch) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const clearFilters = () => {
    setFilters({ type: "all", branch: "all", year: "all", status: "all", q: "" });
    setPage(1);
  };

  /* ───── การเลือกหลายรายการ ───── */
  const selectedRows = withStatus.filter((r) => selected.has(r._key));
  const pageKeys = pageRows.map((r) => r._key);
  const allPageSelected = pageKeys.length > 0 && pageKeys.every((k) => selected.has(k));

  const toggleSelect = (key) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const togglePage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      pageKeys.forEach((k) => (allPageSelected ? next.delete(k) : next.add(k)));
      return next;
    });

  const selectAllFiltered = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      filtered.forEach((r) => next.add(r._key));
      return next;
    });

  /* ───── เปิด/ปิดการสอบ ───── */
  const applyEnabled = async (targets, enable) => {
    const idsByType = { midterm: [], final: [] };
    targets.forEach((r) => idsByType[r._type].push(r.id));

    const results = await Promise.all(
      Object.entries(idsByType)
        .filter(([, ids]) => ids.length > 0)
        .map(([type, ids]) =>
          supabase
            .from(EXAM_TYPES[type].table)
            .update({ is_enabled: enable })
            .in("id", ids)
        )
    );
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error;
  };

  const handleToggle = async (row) => {
    const enable = row.is_enabled === false;

    if (!enable) {
      const res = await Swal.fire({
        icon: "warning",
        title: "ปิดการสอบทันที?",
        html: `<b>${esc(row.subject_name)}</b><br>นักเรียนจะเข้าสอบไม่ได้ทันที แม้อยู่ในช่วงเวลาสอบ`,
        showCancelButton: true,
        confirmButtonColor: "#DC2626",
        confirmButtonText: "ปิดการสอบ",
        cancelButtonText: "ยกเลิก",
      });
      if (!res.isConfirmed) return;
    }

    try {
      setBusyKey(row._key);
      await applyEnabled([row], enable);
      await fetchAll(true);
    } catch (err) {
      Swal.fire({ icon: "error", title: "เปลี่ยนสถานะไม่สำเร็จ", text: err.message, confirmButtonColor: ACCENT });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulk = async (enable) => {
    // เปลี่ยนเฉพาะรายการที่สถานะจะเปลี่ยนจริง
    const targets = selectedRows.filter((r) =>
      enable ? r.is_enabled === false : r.is_enabled !== false
    );

    if (targets.length === 0) {
      Swal.fire({
        icon: "info",
        title: enable ? "รายการที่เลือกเปิดอยู่แล้วทั้งหมด" : "รายการที่เลือกปิดอยู่แล้วทั้งหมด",
        confirmButtonColor: ACCENT,
      });
      return;
    }

    const res = await Swal.fire({
      icon: enable ? "question" : "warning",
      title: enable ? `เปิดการสอบ ${targets.length} รายการ?` : `ปิดการสอบ ${targets.length} รายการทันที?`,
      text: enable
        ? "นักเรียนจะเข้าสอบได้ตามช่วงเวลาที่กำหนดไว้"
        : "นักเรียนจะเข้าสอบรายการเหล่านี้ไม่ได้ทันที แม้อยู่ในช่วงเวลาสอบ",
      showCancelButton: true,
      confirmButtonColor: enable ? "#16a34a" : "#DC2626",
      confirmButtonText: enable ? "เปิดการสอบ" : "ปิดการสอบ",
      cancelButtonText: "ยกเลิก",
    });
    if (!res.isConfirmed) return;

    try {
      setBulkBusy(true);
      await applyEnabled(targets, enable);
      await fetchAll(true);
      setSelected(new Set());
      Swal.fire({
        icon: "success",
        title: enable ? "เปิดการสอบแล้ว" : "ปิดการสอบแล้ว",
        text: `${targets.length} รายการ`,
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({ icon: "error", title: "ดำเนินการไม่สำเร็จ", text: err.message, confirmButtonColor: ACCENT });
    } finally {
      setBulkBusy(false);
    }
  };

  /* ───── ลบ ───── */
  const handleDelete = async (row) => {
    const res = await Swal.fire({
      icon: "warning",
      title: "ลบรายการข้อสอบนี้?",
      html: `<b>${esc(row.subject_name)}</b><br>${EXAM_TYPES[row._type].label} · ${esc(row.branch)} · ${esc(row.year)}<br>จะถูกลบออกจากระบบถาวร`,
      showCancelButton: true,
      confirmButtonColor: "#DC2626",
      confirmButtonText: "ลบ",
      cancelButtonText: "ยกเลิก",
    });
    if (!res.isConfirmed) return;

    try {
      const { error } = await supabase
        .from(EXAM_TYPES[row._type].table)
        .delete()
        .eq("id", row.id);
      if (error) throw error;
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(row._key);
        return next;
      });
      if (form?.key === row._key) setForm(null);
      fetchAll(true);
    } catch (err) {
      Swal.fire({ icon: "error", title: "ลบไม่สำเร็จ", text: err.message, confirmButtonColor: ACCENT });
    }
  };

  /* ───── ฟอร์มเพิ่ม/แก้ไข ───── */
  const openAdd = () => {
    const branch = filters.branch !== "all" ? filters.branch : EMPTY_FORM.branch;
    const years = yearsOf(branch);
    setForm({
      ...EMPTY_FORM,
      type: filters.type !== "all" ? filters.type : "midterm",
      branch,
      year: years.includes(filters.year) ? filters.year : years[0],
    });
  };

  const openEdit = (row) =>
    setForm({
      mode: "edit",
      key: row._key,
      id: row.id,
      type: row._type,
      branch: row.branch,
      year: row.year,
      subject: row.subject_name || "",
      link: row.link || "",
      opensAt: toLocalInputValue(row.opens_at),
      closesAt: toLocalInputValue(row.closes_at),
    });

  const patchForm = (patch) => setForm((f) => ({ ...f, ...patch }));

  const changeFormBranch = (branch) => {
    const years = yearsOf(branch);
    patchForm({ branch, year: years.includes(form.year) ? form.year : years[0] });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const subject = form.subject.trim();
    let link = form.link.trim();
    if (!subject || !link) {
      Swal.fire({ icon: "warning", title: "กรอกข้อมูลไม่ครบ", text: "กรุณาระบุชื่อวิชาและลิงก์ข้อสอบ", confirmButtonColor: ACCENT });
      return;
    }
    if (!/^https?:\/\//i.test(link)) link = `https://${link}`;

    const opensAt = fromLocalInputValue(form.opensAt);
    const closesAt = fromLocalInputValue(form.closesAt);
    if (opensAt && closesAt && new Date(closesAt) <= new Date(opensAt)) {
      Swal.fire({ icon: "warning", title: "เวลาไม่ถูกต้อง", text: "เวลาปิดสอบต้องอยู่หลังเวลาเปิดสอบ", confirmButtonColor: ACCENT });
      return;
    }

    const table = EXAM_TYPES[form.type].table;
    const payload = {
      branch: form.branch,
      year: form.year,
      subject_name: subject,
      link,
      opens_at: opensAt,
      closes_at: closesAt,
    };

    try {
      setSaving(true);
      const { error } =
        form.mode === "add"
          ? await supabase.from(table).insert([payload])
          : await supabase.from(table).update(payload).eq("id", form.id);
      if (error) throw error;

      await Swal.fire({
        icon: "success",
        title: form.mode === "add" ? "เพิ่มข้อสอบเรียบร้อย" : "แก้ไขข้อมูลเรียบร้อย",
        timer: 1200,
        showConfirmButton: false,
      });
      setForm(null);
      fetchAll(true);
    } catch (err) {
      Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: err.message, confirmButtonColor: ACCENT });
    } finally {
      setSaving(false);
    }
  };

  /* ───── ส่วนแสดงผล ───── */
  const timeText = (r) => ({
    open: r.opens_at ? formatThaiDateTime(r.opens_at) : "เปิดทันที",
    close: r.closes_at ? formatThaiDateTime(r.closes_at) : "ไม่กำหนดเวลาปิด",
  });

  const GRID = "28px minmax(0,2fr) minmax(150px,1.4fr) 56px 172px";

  const compact = (st) => (isMobile ? st : { ...st, padding: "6px 9px" });

  const actionButtons = (r) => (
    <div style={{ display: "flex", gap: 6, justifyContent: isMobile ? "flex-start" : "flex-end", flexWrap: isMobile ? "wrap" : "nowrap" }}>
      <a
        href={r.link}
        target="_blank"
        rel="noreferrer"
        title="เปิดลิงก์ข้อสอบ"
        style={compact(smallBtn("#f0fdf4", "#16a34a", "#bbf7d0"))}
      >
        ลิงก์ ↗
      </a>
      <button type="button" onClick={() => openEdit(r)} style={compact(smallBtn("#fff7ed", "#c2410c", "#fed7aa"))}>
        แก้ไข
      </button>
      <button type="button" onClick={() => handleDelete(r)} style={compact(smallBtn("#fef2f2", "#ef4444", "#fecaca"))}>
        ลบ
      </button>
    </div>
  );

  return (
    <div>
      {/* การ์ดสรุป (กดเพื่อกรองตามสถานะ) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(118px, 1fr))",
          gap: 10,
          marginBottom: 14,
        }}
      >
        {STAT_CARDS.map((s) => {
          const active = filters.status === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setFilter({ status: s.key })}
              style={{
                textAlign: "left",
                padding: "12px 14px",
                borderRadius: 12,
                cursor: "pointer",
                background: active ? "#fff8eb" : "#fff",
                border: `1.5px solid ${active ? ACCENT : "#e2e8f0"}`,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 600, color: "#94a3b8" }}>{s.label}</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: s.color, lineHeight: 1.3 }}>
                {loading ? "…" : counts[s.key]}
              </div>
            </button>
          );
        })}
      </div>

      {/* แถบค้นหา/กรอง */}
      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
          padding: 12,
          marginBottom: 14,
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
        }}
      >
        <input
          type="search"
          placeholder="ค้นหาชื่อรายวิชา..."
          value={filters.q}
          onChange={(e) => setFilter({ q: e.target.value })}
          style={{ ...inputStyle, flex: "1 1 180px", width: "auto" }}
        />
        <select
          value={filters.type}
          onChange={(e) => setFilter({ type: e.target.value })}
          style={{ ...inputStyle, flex: "0 1 130px", width: "auto" }}
        >
          <option value="all">ทุกประเภท</option>
          <option value="midterm">กลางภาค</option>
          <option value="final">ปลายภาค</option>
        </select>
        <select
          value={filters.branch}
          onChange={(e) => setFilter({ branch: e.target.value, year: "all" })}
          style={{ ...inputStyle, flex: "1 1 160px", width: "auto" }}
        >
          <option value="all">ทุกสาขา</option>
          {BRANCH_STRUCTURE.map((b) => (
            <option key={b.branch} value={b.branch}>
              {b.branch}
            </option>
          ))}
        </select>
        <select
          value={filters.year}
          onChange={(e) => setFilter({ year: e.target.value })}
          style={{ ...inputStyle, flex: "0 1 120px", width: "auto" }}
        >
          <option value="all">ทุกชั้น</option>
          {(filters.branch === "all" ? ALL_YEARS : yearsOf(filters.branch)).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {filtersActive && (
          <button type="button" onClick={clearFilters} style={smallBtn("#fff", "#64748b", "#cbd5e1")}>
            ล้างตัวกรอง
          </button>
        )}
        <button type="button" onClick={() => fetchAll()} style={smallBtn("#fff", "#475569", "#cbd5e1")}>
          ↻ รีเฟรช
        </button>
        <button
          type="button"
          onClick={openAdd}
          style={{
            padding: "9px 16px",
            background: ACCENT,
            color: "#fff",
            border: "none",
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
            whiteSpace: "nowrap",
            boxShadow: "0 4px 12px rgba(217, 119, 6, 0.25)",
          }}
        >
          + เพิ่มข้อสอบ
        </button>
      </div>

      {/* ฟอร์มเพิ่ม/แก้ไข */}
      {form && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          style={{
            background: "#fffdfa",
            border: `1.5px solid ${ACCENT}`,
            borderRadius: 14,
            padding: 18,
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: "0 0 12px", fontSize: 15, color: "#0f172a" }}>
            {form.mode === "add" ? "➕ เพิ่มข้อสอบใหม่" : "✏️ แก้ไขข้อสอบ"}
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1.4fr 1fr", gap: 12, marginBottom: 12 }}>
            <div>
              <label style={labelStyle}>ประเภทการสอบ</label>
              <select
                value={form.type}
                disabled={form.mode === "edit"}
                onChange={(e) => patchForm({ type: e.target.value })}
                style={inputStyle}
              >
                <option value="midterm">กลางภาค</option>
                <option value="final">ปลายภาค</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>สาขาวิชา</label>
              <select value={form.branch} onChange={(e) => changeFormBranch(e.target.value)} style={inputStyle}>
                {BRANCH_STRUCTURE.map((b) => (
                  <option key={b.branch} value={b.branch}>
                    {b.branch}
                  </option>
                ))}
                {!BRANCH_STRUCTURE.some((b) => b.branch === form.branch) && (
                  <option value={form.branch}>{form.branch}</option>
                )}
              </select>
            </div>
            <div>
              <label style={labelStyle}>ระดับชั้น</label>
              <select value={form.year} onChange={(e) => patchForm({ year: e.target.value })} style={inputStyle}>
                {yearsOf(form.branch).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
                {!yearsOf(form.branch).includes(form.year) && <option value={form.year}>{form.year}</option>}
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div>
              <label style={labelStyle}>ชื่อรายวิชา</label>
              <input
                type="text"
                required
                placeholder="เช่น การเขียนโปรแกรม"
                value={form.subject}
                onChange={(e) => patchForm({ subject: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>ลิงก์ข้อสอบ (URL)</label>
              <input
                type="text"
                required
                placeholder="https://..."
                value={form.link}
                onChange={(e) => patchForm({ link: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>เวลาเปิดสอบ (ไม่บังคับ)</label>
              <input
                type="datetime-local"
                value={form.opensAt}
                onChange={(e) => patchForm({ opensAt: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>เวลาปิดสอบ (ไม่บังคับ)</label>
              <input
                type="datetime-local"
                value={form.closesAt}
                onChange={(e) => patchForm({ closesAt: e.target.value })}
                style={inputStyle}
              />
            </div>
          </div>

          <p style={{ margin: "0 0 12px", fontSize: 12, color: "#94a3b8" }}>
            ใช้เวลาประเทศไทย • เว้นเวลาเปิดว่าง = เปิดสอบทันที • เว้นเวลาปิดว่าง = ไม่กำหนดเวลาปิด
          </p>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="submit"
              disabled={saving}
              style={{ ...smallBtn(ACCENT, "#fff", ACCENT), padding: "8px 18px", opacity: saving ? 0.7 : 1 }}
            >
              {saving ? "กำลังบันทึก..." : form.mode === "add" ? "เพิ่มข้อสอบ" : "บันทึกการแก้ไข"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setForm(null)}
              style={{ ...smallBtn("#f1f5f9", "#475569", "#e2e8f0"), padding: "8px 18px" }}
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      {/* แถบจัดการหลายรายการ */}
      {selected.size > 0 && (
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
            padding: "10px 14px",
            marginBottom: 14,
            background: "#fff8eb",
            border: "1px solid #fde68a",
            borderRadius: 12,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 700, color: "#92400e", marginRight: "auto" }}>
            เลือกแล้ว {selected.size} รายการ
          </span>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => handleBulk(false)}
            style={smallBtn("#fef2f2", "#b91c1c", "#fecaca")}
          >
            ⏸ ปิดสอบที่เลือก
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => handleBulk(true)}
            style={smallBtn("#ecfdf5", "#047857", "#a7f3d0")}
          >
            ▶ เปิดสอบที่เลือก
          </button>
          <button type="button" onClick={() => setSelected(new Set())} style={smallBtn("#fff", "#64748b", "#cbd5e1")}>
            ล้างที่เลือก
          </button>
        </div>
      )}

      {/* ตาราง/รายการ */}
      {loading ? (
        <p style={{ textAlign: "center", padding: "40px 0", color: "#64748b", fontSize: 14, background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0" }}>
          กำลังโหลดข้อมูลข้อสอบ...
        </p>
      ) : loadError ? (
        <div style={{ padding: "16px 18px", borderRadius: 12, background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", fontSize: 13, lineHeight: 1.7 }}>
          โหลดข้อมูลข้อสอบไม่สำเร็จ: {loadError}
          <div>
            <button type="button" onClick={() => fetchAll()} style={{ ...smallBtn("#fff", "#991b1b", "#fecaca"), marginTop: 8 }}>
              ลองอีกครั้ง
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 20px", background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0", color: "#64748b", fontSize: 14 }}>
          {rows.length === 0 ? "ยังไม่มีรายการข้อสอบในระบบ" : "ไม่พบข้อสอบที่ตรงกับตัวกรอง"}
        </div>
      ) : isMobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {pageRows.map((r) => {
            const t = timeText(r);
            return (
              <div
                key={r._key}
                style={{
                  background: "#fff",
                  borderRadius: 14,
                  padding: 16,
                  border: "1px solid #e2e8f0",
                  borderLeft: `4px solid ${EXAM_TYPES[r._type].color}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <input type="checkbox" checked={selected.has(r._key)} onChange={() => toggleSelect(r._key)} aria-label={`เลือก ${r.subject_name}`} />
                  <TypeChip type={r._type} />
                  <StatusBadge status={r._status} />
                  <span style={{ marginLeft: "auto" }}>
                    <Switch on={r.is_enabled !== false} busy={busyKey === r._key} onClick={() => handleToggle(r)} label={`เปิด/ปิดการสอบ ${r.subject_name}`} />
                  </span>
                </div>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: "#1e293b", margin: "10px 0 2px", lineHeight: 1.4 }}>{r.subject_name}</h3>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  {r.branch} · {r.year}
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
                  เปิด: {t.open}
                  <br />
                  ปิด: {t.close}
                </div>
                <div style={{ marginTop: 12 }}>{actionButtons(r)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0", overflow: "hidden" }}>
          <div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                gap: 12,
                alignItems: "center",
                padding: "12px 16px",
                background: "#f8fafc",
                borderBottom: "1px solid #e2e8f0",
                fontSize: 12,
                fontWeight: 600,
                color: "#64748b",
              }}
            >
              <input type="checkbox" checked={allPageSelected} onChange={togglePage} aria-label="เลือกทั้งหน้านี้" />
              <span>รายวิชา</span>
              <span>สถานะ / ช่วงเวลาสอบ</span>
              <span>เปิดสอบ</span>
              <span style={{ textAlign: "right" }}>จัดการ</span>
            </div>

            {allPageSelected && filtered.length > pageRows.length && selected.size < filtered.length && (
              <div style={{ padding: "8px 16px", background: "#fffbeb", borderBottom: "1px solid #fde68a", fontSize: 12, color: "#92400e" }}>
                เลือกครบ {pageRows.length} รายการในหน้านี้แล้ว{" "}
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  style={{ background: "none", border: "none", padding: 0, color: "#b45309", fontWeight: 700, cursor: "pointer", textDecoration: "underline", fontSize: 12 }}
                >
                  เลือกทั้งหมด {filtered.length} รายการที่กรองอยู่
                </button>
              </div>
            )}

            {pageRows.map((r, idx) => {
              const t = timeText(r);
              const on = r.is_enabled !== false;
              return (
                <div
                  key={r._key}
                  style={{
                    display: "grid",
                    gridTemplateColumns: GRID,
                    gap: 12,
                    alignItems: "center",
                    padding: "12px 16px",
                    background: selected.has(r._key) ? "#fffbeb" : idx % 2 === 0 ? "#fff" : "#fafafa",
                    borderBottom: "1px solid #f1f5f9",
                  }}
                >
                  <input type="checkbox" checked={selected.has(r._key)} onChange={() => toggleSelect(r._key)} aria-label={`เลือก ${r.subject_name}`} />
                  <div style={{ minWidth: 0 }}>
                    <span
                      title={r.subject_name}
                      style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                    >
                      {r.subject_name}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
                      <TypeChip type={r._type} />
                      <span style={{ fontSize: 12, color: "#64748b" }}>
                        {r.branch} · {r.year}
                      </span>
                    </div>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <StatusBadge status={r._status} />
                    <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.6, marginTop: 4 }}>
                      <div>เปิด: {t.open}</div>
                      <div>ปิด: {t.close}</div>
                    </div>
                  </div>
                  <div title={on ? "เปิดสอบอยู่ตามเวลา" : "ครูปิดการสอบ"}>
                    <Switch on={on} busy={busyKey === r._key} onClick={() => handleToggle(r)} label={`เปิด/ปิดการสอบ ${r.subject_name}`} />
                  </div>
                  {actionButtons(r)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!loading && !loadError && filtered.length > 0 && (
        <>
          <Pagination page={safePage} total={filtered.length} pageSize={PAGE_SIZE} onChange={setPage} accent={ACCENT} />
          <p style={{ margin: "14px 0 0", fontSize: 12, color: "#94a3b8", lineHeight: 1.7 }}>
            สวิตช์ปิด = นักเรียนเข้าสอบไม่ได้ทันที (ชนะเวลาที่ตั้งไว้เสมอ) • สวิตช์เปิด = เข้าสอบได้ตามช่วงเวลาที่กำหนด
          </p>
        </>
      )}
    </div>
  );
}