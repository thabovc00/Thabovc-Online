/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/purity */
// src/StudentCheckInPage.jsx  (route: /check-in/:courseId)
// หน้าเช็คชื่อของนักเรียน (ออกแบบสำหรับมือถือ): ระบบรู้ห้องของนักเรียนจากบัญชีที่ล็อกอิน
// ครูเปิดรอบ "ครั้งที่ N" → นักเรียนกดปุ่มเดียวเพื่อยืนยันเข้าเรียน ไม่ต้องหาชื่อในรายชื่อ และไม่แสดงเลขบัตร

import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Swal from "sweetalert2";
import Navbar from "./components/Navbar";
import { supabase } from "./supabaseClient";
import { logActivity } from "./activityLog";

const STATUS = {
  present: { label: "มา", color: "#15803d", bg: "#dcfce7" },
  late: { label: "สาย", color: "#b45309", bg: "#fef3c7" },
  absent: { label: "ขาด", color: "#b91c1c", bg: "#fee2e2" },
  leave: { label: "ลา", color: "#1d4ed8", bg: "#dbeafe" },
  pending: { label: "…", color: "#64748b", bg: "#f1f5f9" },
};

const REASONS = {
  no_roster: "ไม่พบชื่อของคุณในรายชื่อห้องเรียน กรุณาแจ้งครู",
  not_enrolled: "คุณยังไม่ได้ลงทะเบียนวิชานี้",
  no_open_round: "รอบเช็คชื่อปิดแล้ว หรือครูยังไม่ได้เปิด",
};

const roomLabel = (level, room) => `${String(level).split(".")[0]}.${room}`;
const timeText = (iso) =>
  new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

function Countdown({ closesAt, offsetMs }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((new Date(closesAt).getTime() - (Date.now() + offsetMs)) / 1000));
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return <b style={{ fontVariantNumeric: "tabular-nums" }}>{mm}:{ss}</b>;
}

const card = { background: "#fff", borderRadius: 18, border: "1px solid #e2e8f0", padding: 20 };

export default function StudentCheckInPage() {
  const navigate = useNavigate();
  const { courseId } = useParams();
  const username = (localStorage.getItem("userName") || "").trim();
  const isStudent =
    localStorage.getItem("isLoggedIn") === "true" && (localStorage.getItem("userRole") || "student") === "student";

  // ย้อนกลับไปหน้าที่เพิ่งมา (เช่นหน้าวิชา) ถ้าเปิดหน้านี้ตรง ๆ ให้ไปหน้าวิชานั้นแทน
  const openedInNewTab = !!window.opener; // เปิดมาจากปุ่มที่สั่งเปิดแท็บใหม่
  const goBack = () => {
    const fallback = `/course/${encodeURIComponent(courseId)}`;
    if (openedInNewTab) {
      window.close(); // ปิดแท็บนี้ กลับไปแท็บเดิมที่ยังค้างอยู่
      setTimeout(() => navigate(fallback), 200); // ถ้าเบราว์เซอร์ไม่ยอมปิด ให้พาไปหน้าเดิมแทน
      return;
    }
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate(fallback);
  };

  const [course, setCourse] = useState(null);
  const [data, setData] = useState(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const { data: res, error: err } = await supabase.rpc("student_get_status", {
        p_username: username, p_course_id: courseId,
      });
      if (err) {
        setError(err.code === "PGRST202" ? "ระบบเช็คชื่อยังไม่พร้อมใช้งาน (ผู้ดูแลต้องติดตั้งฟังก์ชันใน Supabase)" : err.message);
      } else {
        setError("");
        setData(res);
        if (res?.now) setOffsetMs(new Date(res.now).getTime() - Date.now());
      }
      if (!silent) setLoading(false);
    },
    [username, courseId]
  );

  useEffect(() => {
    if (!isStudent || !username) {
      navigate("/");
      return;
    }
    load();
    supabase
      .from("courses")
      .select("subject, subject_code, color")
      .eq("id", courseId)
      .maybeSingle()
      .then(({ data: c }) => setCourse(c || null));
  }, [isStudent, username, courseId, load, navigate]);

  // รีเฟรชเงียบ ๆ ทุก 15 วินาที (เฉพาะตอนเปิดหน้านี้อยู่) เพื่อให้ปุ่มขึ้นทันทีที่ครูเปิดรอบ
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) load(true);
    }, 15000);
    return () => clearInterval(id);
  }, [load]);

  const checkIn = async () => {
    setBusy(true);
    const { data: res, error: err } = await supabase.rpc("student_check_in", {
      p_username: username, p_course_id: courseId,
    });
    setBusy(false);

    if (err || !res?.ok) {
      await Swal.fire({
        icon: "error", title: "เช็คชื่อไม่สำเร็จ",
        text: err ? err.message : REASONS[res?.reason] || "เกิดข้อผิดพลาด",
        confirmButtonText: "ตกลง",
      });
      load(true);
      return;
    }

    logActivity("attendance_checkin", { target: courseId, meta: { round: res.round_no, status: res.status } });
    await Swal.fire({
      icon: "success",
      title: res.status === "late" ? "เช็คชื่อแล้ว (สาย)" : "เช็คชื่อสำเร็จ!",
      text: `ครั้งที่ ${res.round_no}`,
      timer: 1800, showConfirmButton: false,
    });
    load(true);
  };

  // ── สรุปประวัติ ──
  const history = data?.history || [];
  const totalRounds = data?.total_rounds || 18;
  const byNo = Object.fromEntries(history.map((h) => [h.round_no, h.status]));
  const counted = history.filter((h) => h.status !== "pending");
  const attended = counted.filter((h) => h.status === "present" || h.status === "late").length;
  const leaves = counted.filter((h) => h.status === "leave").length;
  const denom = counted.length - leaves;
  const pct = denom > 0 ? Math.round((attended * 100) / denom) : null;

  const s = data?.student;
  const round = data?.round;
  const lateNow = round?.late_after && Date.now() + offsetMs > new Date(round.late_after).getTime();
  // ถ้ากำลังเปิดเช็คชื่อและยังไม่ได้เช็ค → แสดงปุ่มใหญ่ติดขอบล่างจอ (กดได้เลยโดยไม่ต้องเลื่อน)
  const needsBar = data?.state === "open" && !data?.my_status;

  return (
    <>
      <Navbar />
      <div style={{ width: "100%", maxWidth: 900, margin: "0 auto", boxSizing: "border-box", padding: `14px 12px ${needsBar ? 130 : 40}px` }}>
        <button
          onClick={goBack}
          style={{ border: "1px solid #cbd5e1", background: "#fff", color: "#475569", borderRadius: 10, padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", marginBottom: 14 }}
        >
          {openedInNewTab ? "✕ ปิดหน้านี้" : "← กลับ"}
        </button>

        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: course?.color || "#2563eb" }}>{course?.subject_code || courseId}</div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1e293b", margin: "2px 0 0", lineHeight: 1.4 }}>
            {course?.subject || "เช็คชื่อเข้าเรียน"}
          </h1>
        </div>

        {loading ? (
          <div style={{ ...card, textAlign: "center", color: "#64748b" }}>กำลังโหลด...</div>
        ) : error ? (
          <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 14 }}>{error}</div>
        ) : data?.state === "no_roster" || data?.state === "not_enrolled" ? (
          <div style={{ ...card, textAlign: "center", color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", fontSize: 14, lineHeight: 1.7 }}>
            ⚠️ {REASONS[data.state]}
          </div>
        ) : (
          <>
            {/* ข้อมูลของฉัน */}
            <div style={{ ...card, padding: "14px 16px", marginBottom: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: "#1e293b", overflowWrap: "anywhere" }}>
                  {`${s.prefix || ""}${s.first_name} ${s.last_name || ""}`.trim()}
                </div>
                <div style={{ fontSize: 12, color: "#64748b" }}>ห้อง {roomLabel(s.level, s.room)}</div>
              </div>
              {pct != null && (
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: pct < 80 ? "#b91c1c" : "#15803d" }}>{pct}%</div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>เวลาเรียน</div>
                </div>
              )}
            </div>

            {/* สถานะรอบปัจจุบัน */}
            {data.state === "open" ? (
              <div style={{ ...card, textAlign: "center", border: "2px solid #86efac", background: "#f0fdf4", marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#15803d" }}>🟢 กำลังเปิดเช็คชื่อ</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "#14532d", margin: "6px 0 2px" }}>
                  ครั้งที่ {round.round_no} <span style={{ fontSize: 15, fontWeight: 600, color: "#4d7c5f" }}>จาก {totalRounds}</span>
                </div>
                <div style={{ fontSize: 13, color: "#475569", marginBottom: 16 }}>
                  ปิดใน <Countdown closesAt={round.closes_at} offsetMs={offsetMs} />
                  {round.late_after && !data.my_status && (
                    <div style={{ marginTop: 4, color: lateNow ? "#b45309" : "#64748b" }}>
                      {lateNow ? "ตอนนี้เลยเวลาแล้ว จะนับเป็น \"สาย\"" : `กดหลัง ${timeText(round.late_after)} น. จะนับเป็น "สาย"`}
                    </div>
                  )}
                </div>

                {data.my_status ? (
                  <div style={{ padding: "16px 0", borderRadius: 14, background: "#fff", border: "1px solid #bbf7d0" }}>
                    <div style={{ fontSize: 34 }}>✅</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "#15803d" }}>เช็คชื่อแล้ว ({STATUS[data.my_status]?.label})</div>
                  </div>
                ) : (
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#15803d" }}>👇 กดปุ่มสีเขียวด้านล่างเพื่อยืนยันเข้าเรียน</div>
                )}
              </div>
            ) : (
              <div style={{ ...card, textAlign: "center", marginBottom: 12, color: "#64748b" }}>
                <div style={{ fontSize: 30 }}>🕐</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "#475569", margin: "4px 0" }}>ตอนนี้ยังไม่เปิดเช็คชื่อ</div>
                <div style={{ fontSize: 12 }}>หน้านี้อัปเดตเองอัตโนมัติ เมื่อครูเปิดเช็คชื่อจะมีปุ่มขึ้นให้กด</div>
                <button
                  onClick={() => load(true)}
                  style={{ marginTop: 14, width: "100%", minHeight: 48, borderRadius: 14, border: "1px solid #cbd5e1", background: "#fff", color: "#475569", fontSize: 15, fontWeight: 700, cursor: "pointer" }}
                >
                  🔄 รีเฟรชตอนนี้
                </button>
              </div>
            )}

            {/* ประวัติ */}
            <div style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: "#1e293b" }}>ประวัติการเข้าเรียน</span>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>เข้าเรียน {attended} / {counted.length} ครั้ง</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(56px, 1fr))", gap: 6 }}>
                {Array.from({ length: totalRounds }, (_, i) => i + 1).map((n) => {
                  const st = byNo[n];
                  const m = STATUS[st];
                  return (
                    <div key={n} style={{ textAlign: "center", padding: "6px 0", borderRadius: 10, background: m ? m.bg : "#f8fafc", border: m ? "none" : "1px dashed #e2e8f0" }}>
                      <div style={{ fontSize: 10, color: "#94a3b8" }}>{n}</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: m ? m.color : "#cbd5e1" }}>{m ? m.label : "·"}</div>
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 10, lineHeight: 1.7 }}>
                · = ยังไม่เปิดเช็คชื่อ · ครั้งที่ปิดแล้วและไม่ได้เช็ค นับเป็น "ขาด" · เวลาเรียนต่ำกว่า 80% แสดงเป็นสีแดง
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── แถบปุ่มเช็คชื่อติดขอบล่างจอ: อยู่ในระยะนิ้วโป้ง กดได้ทันทีโดยไม่ต้องเลื่อนหน้า ── */}
      {needsBar && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 50, background: "rgba(255,255,255,0.96)", backdropFilter: "blur(6px)", borderTop: "1px solid #bbf7d0", boxShadow: "0 -6px 20px rgba(0,0,0,0.08)", padding: "10px 12px calc(12px + env(safe-area-inset-bottom, 0px))" }}>
          <div style={{ maxWidth: 900, margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#475569", marginBottom: 8, fontWeight: 600 }}>
              <span>ครั้งที่ {round.round_no} จาก {totalRounds}</span>
              <span>ปิดใน <Countdown closesAt={round.closes_at} offsetMs={offsetMs} /></span>
            </div>
            <button
              onClick={checkIn}
              disabled={busy}
              style={{ width: "100%", minHeight: 64, borderRadius: 16, border: "none", background: lateNow ? "linear-gradient(135deg,#d97706,#b45309)" : "linear-gradient(135deg,#16a34a,#15803d)", color: "#fff", fontSize: 20, fontWeight: 800, cursor: busy ? "not-allowed" : "pointer", opacity: busy ? 0.7 : 1, boxShadow: "0 6px 16px rgba(22,163,74,0.3)", touchAction: "manipulation" }}
            >
              {busy ? "กำลังบันทึก..." : lateNow ? "✋ ยืนยันเข้าเรียน (สาย)" : "✋ ยืนยันเข้าเรียน"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}