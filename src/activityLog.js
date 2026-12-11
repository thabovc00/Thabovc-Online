// src/activityLog.js
// เก็บประวัติการใช้งานเฉพาะ "เข้าสู่ระบบ" และ "ออกจากระบบ" เท่านั้น
// เพื่อลดจำนวนแถวในตาราง activity_logs
import { supabase } from "./supabaseClient";

const SESSION_KEY = "activitySessionId";
const DEDUPE_MS = 2000;
const recent = new Map();

// action ที่อนุญาตให้บันทึก (ชื่ออื่นจะถูกข้ามทั้งหมด)
const ALLOWED_ACTIONS = new Set(["login_success", "logout"]);

function getSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function currentUser() {
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const first = localStorage.getItem("userFirstName") || "";
  const last = localStorage.getItem("userLastName") || "";
  return {
    username: isLoggedIn ? localStorage.getItem("userName") || null : null,
    display_name: isLoggedIn ? `${first} ${last}`.trim() || null : null,
    role: isLoggedIn ? localStorage.getItem("userRole") || "student" : "guest",
    major: isLoggedIn ? localStorage.getItem("userMajor") || null : null,
    level: isLoggedIn ? localStorage.getItem("userLevel") || null : null,
  };
}

export function logActivity(action, { target = null, meta = {}, user = null } = {}) {
  if (!ALLOWED_ACTIONS.has(action)) return; // บันทึกเฉพาะ login_success / logout
  try {
    const key = `${action}|${target ?? ""}`;
    const now = Date.now();
    if (recent.get(key) && now - recent.get(key) < DEDUPE_MS) return;
    recent.set(key, now);

    const row = {
      ...(user
        ? { username: null, display_name: null, role: "guest", major: null, level: null, ...user }
        : currentUser()),
      action: String(action).slice(0, 64),
      target: target == null ? null : String(target).slice(0, 300),
      meta,
      session_id: getSessionId(),
      // เก็บสั้นลงเพื่อลดขนาดต่อแถว
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 120) : null,
    };

    Promise.resolve(supabase.from("activity_logs").insert([row]))
      .then(({ error }) => {
        if (error) console.warn("logActivity:", error.message);
      })
      .catch(() => {});
  } catch {
    /* ไม่ให้การบันทึกประวัติกระทบการใช้งานหลัก */
  }
}