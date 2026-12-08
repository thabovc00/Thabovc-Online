// src/components/LoginHistory.jsx
// แสดงประวัติเข้า/ออกจากระบบของ "ตัวเอง" ในหน้าข้อมูลส่วนตัว (ใช้ได้ทั้งนักเรียนและครู)
//
// ใช้งาน:
//   <LoginHistory username={...} name={...} level={...} major={...} role="student" />
//   <LoginHistory username={...} name={...} major={...} role="teacher" />
//
// ต้องมีฟังก์ชัน get_login_history ใน Supabase (ไฟล์ supabase/activity_history.sql)
// และต้องมีการบันทึก logActivity("login_success") ตอนล็อกอิน และ logActivity("logout") ตอนออกจากระบบ

import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

const PAGE_SIZE = 5;
const ACTIVE_WINDOW_MS = 30 * 60 * 1000; // ใช้งานล่าสุดไม่เกิน 30 นาที ถือว่ายังอยู่ในระบบ

const fmt = (iso) =>
  iso
    ? new Date(iso).toLocaleString("th-TH", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " น."
    : "";

const cell = { padding: "11px 14px", fontSize: 13, color: "#334155", borderBottom: "1px solid #f1f5f9", verticalAlign: "top" };
const head = { padding: "10px 14px", fontSize: 12, fontWeight: 700, color: "#64748b", background: "#f8fafc", textAlign: "left", whiteSpace: "nowrap" };

export default function LoginHistory({ username, name, level, major, role = "student" }) {
  const uname = username || localStorage.getItem("userName") || "";

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCount, setShowCount] = useState(PAGE_SIZE);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!uname) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const { data, error: rpcError } = await supabase.rpc("get_login_history", { p_username: uname, p_limit: 20 });
        if (!alive) return;
        if (rpcError) {
          setError(rpcError.code === "PGRST202" ? "setup" : rpcError.message);
          setRows([]);
        } else {
          setRows(data || []);
        }
      } catch (err) {
        if (alive) setError(err.message || "โหลดประวัติไม่สำเร็จ");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [uname]);

  const roleLabel = role === "teacher" ? "ตำแหน่ง" : "ชั้นปี";
  const roleValue = role === "teacher" ? "ครูผู้สอน" : level || "-";

  const renderLogout = (r, idx) => {
    if (r.logout_at) return fmt(r.logout_at);
    // eslint-disable-next-line react-hooks/purity
    const sinceLast = r.last_seen_at ? Date.now() - new Date(r.last_seen_at).getTime() : Infinity;
    if (idx === 0 && sinceLast < ACTIVE_WINDOW_MS) {
      return <span style={{ color: "#16a34a", fontWeight: 600 }}>กำลังใช้งานอยู่</span>;
    }
    return (
      <span style={{ color: "#94a3b8" }}>
        ไม่ได้กดออกจากระบบ
        {r.last_seen_at && <span style={{ display: "block", fontSize: 11 }}>ใช้งานล่าสุด {fmt(r.last_seen_at)}</span>}
      </span>
    );
  };

  return (
    <section style={{ marginTop: 28 }}>
      <div style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: "#1e293b", margin: "0 0 4px" }}>ประวัติการเข้าใช้งานของฉัน</h2>
        <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>เวลาเข้าสู่ระบบและออกจากระบบของบัญชีนี้</p>
      </div>

      <div style={{ background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0", overflow: "hidden" }}>
        {/* ข้อมูลผู้ใช้ */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, padding: "14px 16px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
          {[
            ["ชื่อ-นามสกุล", name || "-"],
            [roleLabel, roleValue],
            ["สาขา", major || "-"],
          ].map(([label, value]) => (
            <div key={label}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: "#94a3b8" }}>{label}</p>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#1e293b" }}>{value}</p>
            </div>
          ))}
        </div>

        {loading ? (
          <p style={{ textAlign: "center", padding: "28px 0", color: "#64748b", fontSize: 14, margin: 0 }}>กำลังโหลดประวัติ...</p>
        ) : error === "setup" ? (
          <p style={{ padding: "20px 16px", color: "#92400e", background: "#fffbeb", fontSize: 13, margin: 0, lineHeight: 1.7 }}>
            ระบบประวัติการใช้งานยังไม่พร้อม: ผู้ดูแลต้องรันไฟล์ activity_history.sql ใน Supabase หนึ่งครั้ง
          </p>
        ) : error ? (
          <p style={{ padding: "20px 16px", color: "#b91c1c", background: "#fef2f2", fontSize: 13, margin: 0 }}>โหลดประวัติไม่สำเร็จ: {error}</p>
        ) : rows.length === 0 ? (
          <p style={{ textAlign: "center", padding: "28px 16px", color: "#64748b", fontSize: 14, margin: 0 }}>
            ยังไม่มีประวัติการเข้าสู่ระบบ ระบบจะเริ่มบันทึกตั้งแต่การเข้าสู่ระบบครั้งถัดไป
          </p>
        ) : (
          <>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 420 }}>
                <thead>
                  <tr>
                    <th style={head}>เข้าสู่ระบบ</th>
                    <th style={head}>ออกจากระบบ</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, showCount).map((r, idx) => (
                    <tr key={r.login_at}>
                      <td style={cell}>{fmt(r.login_at)}</td>
                      <td style={cell}>{renderLogout(r, idx)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > PAGE_SIZE && (
              <div style={{ textAlign: "center", padding: "10px" }}>
                <button
                  onClick={() => setShowCount((c) => (c >= rows.length ? PAGE_SIZE : rows.length))}
                  style={{ border: "1px solid #cbd5e1", background: "#fff", color: "#475569", borderRadius: 8, padding: "6px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                >
                  {showCount >= rows.length ? "แสดงน้อยลง" : `แสดงทั้งหมด (${rows.length} ครั้ง)`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}