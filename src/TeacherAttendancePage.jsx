/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/purity */
// src/TeacherAttendancePage.jsx  (route: /attendance)
// หน้าเช็คชื่อของครู: เลือกวิชา + ห้อง → เปิดรอบ "ครั้งที่ N" → ดูสมุดเช็คชื่อ 18 ครั้ง และแก้สถานะรายคน
// ข้อมูลทั้งหมดผ่านฟังก์ชัน Supabase (attendance_functions.sql) ไม่แสดงเลขบัตรประชาชน

import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Swal from "sweetalert2";
import Navbar from "./components/Navbar";
import { supabase } from "./supabaseClient";

const MAX_ROUNDS = 18;

const STATUS = {
  present: { label: "มา", color: "#15803d", bg: "#dcfce7" },
  late: { label: "สาย", color: "#b45309", bg: "#fef3c7" },
  absent: { label: "ขาด", color: "#b91c1c", bg: "#fee2e2" },
  leave: { label: "ลา", color: "#1d4ed8", bg: "#dbeafe" },
};

const MAJOR_TH = {
  automotive: "ช่างยนต์",
  electrical: "ช่างไฟฟ้า",
  electronics: "ช่างอิเล็กทรอนิกส์",
  "digital-business": "เทคโนโลยีธุรกิจดิจิทัล",
  "hospital-business": "ธุรกิจสถานพยาบาล",
  tourism: "การท่องเที่ยว",
  hotel: "การโรงแรม",
  marketing: "การตลาด",
  accounting: "การบัญชี",
  "food-nutrition": "อาหารและโภชนาการ",
  architecture: "สถาปัตยกรรม",
};

// level "ปวช.1" + room "1/2" → "ปวช.1/2"
const roomLabel = (level, room) => `${String(level).split(".")[0]}.${room}`;
const fullName = (s) => `${s.prefix || ""}${s.first_name} ${s.last_name || ""}`.trim();

const friendly = (err) => {
  const msg = err?.message || "";
  if (err?.code === "PGRST202") return "ยังไม่ได้ติดตั้งฟังก์ชันเช็คชื่อใน Supabase (ให้รันไฟล์ attendance_functions.sql)";
  if (msg.includes("not_course_teacher")) return "คุณไม่ได้เป็นผู้สอนวิชานี้";
  if (msg.includes("room_not_found")) return "ไม่พบห้องเรียนนี้";
  if (msg.includes("invalid_round_no")) return `ครั้งที่ต้องอยู่ระหว่าง 1–${MAX_ROUNDS}`;
  return msg || "เกิดข้อผิดพลาด";
};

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

const card = { background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0" };
const label = { fontSize: 12, fontWeight: 600, color: "#64748b", marginBottom: 4, display: "block" };
const field = {
  width: "100%", padding: "9px 10px", borderRadius: 10, border: "1px solid #cbd5e1",
  fontSize: 14, background: "#fff", color: "#1e293b", boxSizing: "border-box",
};

export default function TeacherAttendancePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const wantedCourse = searchParams.get("course"); // เปิดมาจากปุ่มในหน้าวิชา → เลือกวิชานั้นให้เลย
  const username = (localStorage.getItem("userName") || "").trim();
  const isTeacher =
    localStorage.getItem("isLoggedIn") === "true" && localStorage.getItem("userRole") === "teacher";

  // ย้อนกลับไปหน้าที่เพิ่งมา (เช่นหน้าวิชา) ถ้าเปิดหน้านี้ตรง ๆ ไม่มีหน้าก่อนหน้า ให้ไปหน้าวิชา/หน้าครูแทน
  const openedInNewTab = !!window.opener; // เปิดมาจากปุ่มที่สั่งเปิดแท็บใหม่
  const goBack = () => {
    const fallback = wantedCourse ? `/course/${encodeURIComponent(wantedCourse)}` : "/teacher-profile";
    if (openedInNewTab) {
      window.close(); // ปิดแท็บนี้ กลับไปแท็บเดิมที่ยังค้างอยู่
      setTimeout(() => navigate(fallback), 200); // ถ้าเบราว์เซอร์ไม่ยอมปิด ให้พาไปหน้าเดิมแทน
      return;
    }
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate(fallback);
  };

  const [courses, setCourses] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [roomKey, setRoomKey] = useState(""); // "ปวช.1|1/2"
  const [sheet, setSheet] = useState(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [error, setError] = useState("");
  const [roundNo, setRoundNo] = useState(1);
  const [openMinutes, setOpenMinutes] = useState(20);
  const [lateMinutes, setLateMinutes] = useState(10);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(null); // { student, roundNo }
  const [isWide, setIsWide] = useState(() => window.matchMedia("(min-width: 1100px)").matches);

  // จอกว้าง (คอม/แท็บเล็ตแนวนอน): ตารางไม่ต้องเลื่อนข้าง และหัวตารางติดขอบบนขณะเลื่อนหน้า
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1100px)");
    const onChange = (e) => setIsWide(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const [level, room] = roomKey.split("|");

  // ── โหลดรายวิชาที่ครูสอน + รายการห้อง ──
  useEffect(() => {
    if (!isTeacher || !username) {
      navigate("/");
      return;
    }
    let alive = true;
    (async () => {
      try {
        const [teach, allRes, roomRes] = await Promise.all([
          supabase.from("course_teachers").select("course_id").eq("username", username),
          supabase.from("courses").select("id, subject, subject_code, color, created_by").order("subject_code", { ascending: true }),
          supabase.rpc("teacher_list_rooms", { p_teacher: username }),
        ]);
        if (teach.error) throw teach.error;
        if (allRes.error) throw allRes.error;
        if (roomRes.error) throw roomRes.error;

        // ครูทุกคนเปิดเช็คชื่อได้ทุกวิชา (วิชาเดียวอาจมีครูหลายคนสอน) — วิชาของตัวเองขึ้นก่อน
        const mine = new Set((teach.data || []).map((x) => String(x.course_id)));
        const all = (allRes.data || []).map((c) => ({ ...c, isMine: mine.has(String(c.id)) || c.created_by === username }));
        const list = [...all.filter((c) => c.isMine), ...all.filter((c) => !c.isMine)];
        if (!alive) return;
        setCourses(list);
        setRooms(roomRes.data || []);
        const wanted = wantedCourse ? list.find((c) => String(c.id) === wantedCourse) : null;
        const first = wanted || list[0];
        if (first) setCourseId(String(first.id));
        if (roomRes.data?.[0]) setRoomKey(`${roomRes.data[0].level}|${roomRes.data[0].room}`);
      } catch (err) {
        if (alive) setError(friendly(err));
      } finally {
        if (alive) setLoadingInit(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isTeacher, username, navigate, wantedCourse]);

  // ── โหลดสมุดเช็คชื่อ ──
  const loadSheet = useCallback(
    async (silent = false) => {
      if (!courseId || !level || !room) return;
      if (!silent) setLoadingSheet(true);
      const { data, error: err } = await supabase.rpc("teacher_get_sheet", {
        p_teacher: username, p_course_id: courseId, p_level: level, p_room: room,
      });
      if (err) {
        if (!silent) setError(friendly(err));
      } else {
        setError("");
        setSheet(data);
        setOffsetMs(new Date(data.now).getTime() - Date.now());
        if (!silent) {
          const maxNo = Math.max(0, ...data.rounds.map((r) => r.round_no));
          setRoundNo(Math.min(MAX_ROUNDS, maxNo + 1));
        }
      }
      if (!silent) setLoadingSheet(false);
    },
    [courseId, level, room, username]
  );

  useEffect(() => {
    setSheet(null);
    loadSheet();
  }, [loadSheet]);

  const nowMs = Date.now() + offsetMs;
  const rounds = sheet?.rounds || [];
  const students = sheet?.students || [];
  const roundByNo = Object.fromEntries(rounds.map((r) => [r.round_no, r]));
  const active = rounds.find(
    (r) => new Date(r.opens_at).getTime() <= nowMs && new Date(r.closes_at).getTime() > nowMs
  );
  const closedRounds = rounds.filter((r) => new Date(r.closes_at).getTime() <= nowMs);
  const hasActive = !!active;

  // ระหว่างมีรอบเปิดอยู่ รีเฟรชทุก 8 วินาที (เฉพาะตอนเปิดแท็บอยู่) เพื่อเห็นคนเช็คเข้ามาสด ๆ
  useEffect(() => {
    if (!hasActive) return;
    const id = setInterval(() => {
      if (!document.hidden) loadSheet(true);
    }, 8000);
    return () => clearInterval(id);
  }, [hasActive, loadSheet]);

  // ── การกระทำของครู ──
  const openRound = async () => {
    if (roundByNo[roundNo]) {
      const r = await Swal.fire({
        icon: "question", title: `เปิดครั้งที่ ${roundNo} ใหม่?`,
        text: "ครั้งนี้เคยเปิดแล้ว ข้อมูลที่เช็คไว้จะไม่หาย",
        showCancelButton: true, confirmButtonText: "เปิดใหม่", cancelButtonText: "ยกเลิก",
      });
      if (!r.isConfirmed) return;
    }
    setBusy(true);
    const { error: err } = await supabase.rpc("teacher_open_round", {
      p_teacher: username, p_course_id: courseId, p_level: level, p_room: room,
      p_round_no: roundNo, p_open_minutes: openMinutes, p_late_minutes: lateMinutes,
    });
    setBusy(false);
    if (err) {
      Swal.fire({ icon: "error", title: "เปิดเช็คชื่อไม่สำเร็จ", text: friendly(err) });
      return;
    }
    loadSheet(true);
  };

  const closeRound = async (r) => {
    setBusy(true);
    const { error: err } = await supabase.rpc("teacher_close_round", { p_teacher: username, p_round_id: r.id });
    setBusy(false);
    if (err) {
      Swal.fire({ icon: "error", title: "ปิดรอบไม่สำเร็จ", text: friendly(err) });
      return;
    }
    loadSheet(true);
  };

  const setStatus = async (student, no, status) => {
    setMenu(null);
    try {
      let roundId = roundByNo[no]?.id;
      if (!roundId && !status) return; // ล้างค่าในครั้งที่ยังไม่เคยเปิด ไม่ต้องทำอะไร (กันสร้างรอบเปล่า)
      if (!roundId) {
        const { data, error: eErr } = await supabase.rpc("teacher_ensure_round", {
          p_teacher: username, p_course_id: courseId, p_level: level, p_room: room, p_round_no: no,
        });
        if (eErr) throw eErr;
        roundId = data;
      }
      const { error: sErr } = await supabase.rpc("teacher_set_status", {
        p_teacher: username, p_round_id: roundId, p_roster_id: student.roster_id, p_status: status,
      });
      if (sErr) throw sErr;
      loadSheet(true);
    } catch (err) {
      Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: friendly(err) });
    }
  };

  // ── ค่าที่แสดงในตาราง ──
  const cellState = (s, no) => {
    const st = s.records?.[no];
    if (st) return st;
    const r = roundByNo[no];
    if (!r) return null;
    return new Date(r.closes_at).getTime() <= nowMs ? "absent" : "pending";
  };

  // เปอร์เซ็นต์เวลาเรียน = (มา+สาย) ÷ (จำนวนครั้งที่ปิดแล้ว − จำนวนครั้งที่ลา)
  const percent = (s) => {
    let attended = 0;
    let leave = 0;
    closedRounds.forEach((r) => {
      const st = s.records?.[r.round_no];
      if (st === "present" || st === "late") attended += 1;
      else if (st === "leave") leave += 1;
    });
    const denom = closedRounds.length - leave;
    return denom > 0 ? Math.round((attended * 100) / denom) : null;
  };

  const exportCsv = () => {
    const course = courses.find((c) => String(c.id) === courseId);
    const head = ["ลำดับ", "รหัสนักเรียน", "ชื่อ-นามสกุล", ...Array.from({ length: MAX_ROUNDS }, (_, i) => `ครั้งที่ ${i + 1}`), "เวลาเรียน(%)"];
    const lines = students.map((s, i) => {
      const cells = Array.from({ length: MAX_ROUNDS }, (_, k) => {
        const st = cellState(s, k + 1);
        return st && STATUS[st] ? STATUS[st].label : "";
      });
      const p = percent(s);
      return [i + 1, s.student_code || "", fullName(s), ...cells, p == null ? "" : p];
    });
    const csv = [head, ...lines]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `เช็คชื่อ_${course?.subject_code || courseId}_${roomLabel(level, room)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const clampNum = (v, min, max) => Math.max(min, Math.min(max, parseInt(v, 10) || min));
  const checkedNow = active ? students.filter((s) => s.records?.[active.round_no]).length : 0;
  const roomInfo = rooms.find((r) => r.level === level && r.room === room);

  const roundNums = Array.from({ length: MAX_ROUNDS }, (_, i) => i + 1);
  const cellW = isWide ? 40 : 34;

  return (
    <>
      <Navbar />
      <div style={{ width: "100%", maxWidth: 1600, margin: "0 auto", boxSizing: "border-box", padding: isWide ? "16px 20px 60px" : "12px 10px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <button
            onClick={goBack}
            style={{ border: "1px solid #cbd5e1", background: "#fff", color: "#475569", borderRadius: 10, padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {openedInNewTab ? "✕ ปิดหน้านี้" : "← ย้อนกลับ"}
          </button>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1e293b", margin: 0 }}>📋 เช็คชื่อนักเรียน</h1>
        </div>

        {loadingInit ? (
          <p style={{ ...card, padding: 30, textAlign: "center", color: "#64748b" }}>กำลังโหลด...</p>
        ) : courses.length === 0 && !error ? (
          <div style={{ ...card, padding: 30, textAlign: "center", color: "#64748b" }}>
            ยังไม่มีรายวิชาในระบบ
          </div>
        ) : (
          <>
            {/* แผงควบคุมแถวเดียว: วิชา · ห้อง · ครั้งที่ · เวลา · ปุ่มเปิด/ปิด */}
            <div style={{ ...card, padding: 12, marginBottom: 12 }}>
              <div style={{ display: "grid", gap: 10, alignItems: "end", gridTemplateColumns: isWide ? "2.2fr 1.4fr 0.9fr 0.8fr 0.8fr 1.4fr" : "1fr 1fr" }}>
                <div style={{ gridColumn: isWide ? "auto" : "1 / -1" }}>
                  <span style={label}>วิชา</span>
                  <select style={field} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                    {courses.some((c) => c.isMine) && (
                      <optgroup label="วิชาของฉัน">
                        {courses.filter((c) => c.isMine).map((c) => (
                          <option key={c.id} value={String(c.id)}>{(c.subject_code || c.id) + " · " + c.subject}</option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="วิชาอื่น ๆ">
                      {courses.filter((c) => !c.isMine).map((c) => (
                        <option key={c.id} value={String(c.id)}>{(c.subject_code || c.id) + " · " + c.subject}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div style={{ gridColumn: isWide ? "auto" : "1 / -1" }}>
                  <span style={label}>ห้องเรียน</span>
                  <select style={field} value={roomKey} onChange={(e) => setRoomKey(e.target.value)}>
                    {rooms.map((r) => (
                      <option key={`${r.level}|${r.room}`} value={`${r.level}|${r.room}`}>
                        {roomLabel(r.level, r.room)} · {MAJOR_TH[r.major] || r.major || "-"} ({r.student_count} คน)
                      </option>
                    ))}
                  </select>
                </div>

                {active ? (
                  <div style={{ gridColumn: isWide ? "3 / -1" : "1 / -1", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: "8px 12px" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#15803d" }}>
                        🟢 เปิดเช็คชื่อ ครั้งที่ {active.round_no} — ปิดใน <Countdown closesAt={active.closes_at} offsetMs={offsetMs} />
                      </div>
                      <div style={{ fontSize: 12, color: "#475569" }}>เช็คแล้ว <b>{checkedNow}</b> / {students.length} คน (อัปเดตอัตโนมัติ)</div>
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => closeRound(active)}
                      style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: "#ef4444", color: "#fff", fontWeight: 700, fontSize: 13, cursor: busy ? "not-allowed" : "pointer", opacity: busy ? 0.6 : 1 }}
                    >
                      ปิดรอบนี้
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <span style={label}>ครั้งที่ (1–{MAX_ROUNDS})</span>
                      <select style={field} value={roundNo} onChange={(e) => setRoundNo(Number(e.target.value))}>
                        {roundNums.map((n) => (
                          <option key={n} value={n}>ครั้งที่ {n}{roundByNo[n] ? " (เคยเปิด)" : ""}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span style={label}>เปิดนาน (นาที)</span>
                      <input style={field} type="number" min={1} max={240} value={openMinutes} onChange={(e) => setOpenMinutes(clampNum(e.target.value, 1, 240))} />
                    </div>
                    <div>
                      <span style={label}>นับสายหลัง (นาที)</span>
                      <input style={field} type="number" min={0} max={240} value={lateMinutes} onChange={(e) => setLateMinutes(clampNum(e.target.value, 0, 240))} />
                    </div>
                    <button
                      disabled={busy || !sheet}
                      onClick={openRound}
                      style={{ padding: "10px 12px", minHeight: 40, borderRadius: 10, border: "none", background: "#2563eb", color: "#fff", fontWeight: 700, fontSize: 14, cursor: busy || !sheet ? "not-allowed" : "pointer", opacity: busy || !sheet ? 0.6 : 1 }}
                    >
                      ▶ เปิดเช็คชื่อ ครั้งที่ {roundNo}
                    </button>
                  </>
                )}
              </div>
              {error && (
                <p style={{ background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca", padding: "10px 14px", borderRadius: 10, fontSize: 13, margin: "10px 0 0" }}>{error}</p>
              )}
            </div>

            {/* สมุดเช็คชื่อ: เลื่อนด้วยหน้าเว็บอย่างเดียว ไม่มีกรอบเลื่อนซ้อน */}
            <div style={{ ...card, overflow: "clip" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#1e293b" }}>
                  {roomLabel(level || "", room || "")} · {roomInfo ? MAJOR_TH[roomInfo.major] || roomInfo.major : ""} ({students.length} คน)
                </span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {Object.entries(STATUS).map(([k, v]) => (
                    <span key={k} style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: v.bg, color: v.color }}>{v.label}</span>
                  ))}
                  <button onClick={exportCsv} disabled={!students.length} style={{ border: "1px solid #cbd5e1", background: "#fff", color: "#475569", borderRadius: 8, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                    ⬇ ส่งออก CSV
                  </button>
                </div>
              </div>

              {loadingSheet && !sheet ? (
                <p style={{ textAlign: "center", padding: 30, color: "#64748b", margin: 0 }}>กำลังโหลดสมุดเช็คชื่อ...</p>
              ) : (
                <div style={{ overflowX: isWide ? "visible" : "auto", WebkitOverflowScrolling: "touch" }}>
                  <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
                    <thead>
                      <tr>
                        <th style={{ position: "sticky", left: 0, top: isWide ? 64 : 0, zIndex: 6, background: "#f8fafc", padding: "8px 12px", textAlign: "left", fontSize: 12, color: "#64748b", borderBottom: "1px solid #e2e8f0", minWidth: isWide ? 220 : 150 }}>ชื่อ-นามสกุล</th>
                        {roundNums.map((n) => {
                          const isActive = active && active.round_no === n;
                          return (
                            <th key={n} style={{ position: "sticky", top: isWide ? 64 : 0, zIndex: 5, background: isActive ? "#dcfce7" : "#f8fafc", padding: "8px 0", minWidth: cellW + 6, textAlign: "center", fontSize: 12, color: isActive ? "#15803d" : "#64748b", borderBottom: "1px solid #e2e8f0" }}>{n}</th>
                          );
                        })}
                        <th style={{ position: "sticky", top: isWide ? 64 : 0, zIndex: 5, background: "#f8fafc", padding: "8px 10px", fontSize: 12, color: "#64748b", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>เวลาเรียน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s, idx) => {
                        const p = percent(s);
                        return (
                          <tr key={s.roster_id}>
                            <td style={{ position: "sticky", left: 0, zIndex: 4, background: "#fff", padding: "4px 12px", fontSize: 13, color: "#1e293b", borderBottom: "1px solid #f1f5f9", whiteSpace: "nowrap", boxShadow: isWide ? "none" : "2px 0 4px rgba(0,0,0,0.05)" }}>
                              <span style={{ color: "#94a3b8", marginRight: 8 }}>{idx + 1}</span>{fullName(s)}
                            </td>
                            {roundNums.map((n) => {
                              const st = cellState(s, n);
                              const meta = STATUS[st];
                              return (
                                <td key={n} style={{ padding: 2, textAlign: "center", borderBottom: "1px solid #f1f5f9" }}>
                                  <button
                                    onClick={() => setMenu({ student: s, roundNo: n })}
                                    title={`ครั้งที่ ${n}`}
                                    style={{ width: cellW, height: 32, borderRadius: 8, border: meta ? "none" : "1px dashed #e2e8f0", background: meta ? meta.bg : "transparent", color: meta ? meta.color : "#cbd5e1", fontSize: 12, fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}
                                  >
                                    {meta ? meta.label : st === "pending" ? "…" : "·"}
                                  </button>
                                </td>
                              );
                            })}
                            <td style={{ padding: "0 10px", textAlign: "center", fontSize: 13, fontWeight: 700, borderBottom: "1px solid #f1f5f9", color: p == null ? "#cbd5e1" : p < 80 ? "#b91c1c" : "#15803d" }}>
                              {p == null ? "-" : `${p}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <p style={{ fontSize: 12, color: "#94a3b8", marginTop: 10, lineHeight: 1.7 }}>
              แตะที่ช่องเพื่อแก้สถานะ · บันทึกย้อนหลังในครั้งที่ยังไม่เคยเปิดได้ (คนอื่นในครั้งนั้นจะนับเป็น "ขาด" อัตโนมัติ) · ครั้งที่ปิดแล้วและไม่มีการเช็ค นับเป็น "ขาด" ·
              เวลาเรียน = (มา+สาย) ÷ (จำนวนครั้งที่ปิดแล้ว − ครั้งที่ลา) · ต่ำกว่า 80% แสดงเป็นสีแดง
            </p>
          </>
        )}
      </div>

      {/* เมนูเลือกสถานะ */}
      {menu && (
        <div onClick={() => setMenu(null)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 12 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 18, padding: 18, width: "100%", maxWidth: 420 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#1e293b", marginBottom: 2 }}>{fullName(menu.student)}</div>
            <div style={{ fontSize: 12, color: "#64748b", marginBottom: 14 }}>เช็คชื่อ ครั้งที่ {menu.roundNo}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 10 }}>
              {Object.entries(STATUS).map(([k, v]) => (
                <button key={k} onClick={() => setStatus(menu.student, menu.roundNo, k)} style={{ padding: "12px 0", borderRadius: 12, border: "none", background: v.bg, color: v.color, fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
                  {v.label}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setStatus(menu.student, menu.roundNo, null)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "1px solid #cbd5e1", background: "#fff", color: "#475569", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>ล้างค่า</button>
              <button onClick={() => setMenu(null)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", background: "#f1f5f9", color: "#475569", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>ยกเลิก</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}