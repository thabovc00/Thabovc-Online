// src/activityLog.js
// บันทึกประวัติการใช้งานของผู้ใช้ลงตาราง activity_logs (Supabase)
//
// วิธีใช้:
//   import { logActivity } from "./activityLog";
//   logActivity("course_enroll", { target: course.id, meta: { subject: course.subject } });
//
// หลักการ: บันทึกแบบ "ยิงแล้วปล่อย" ไม่ await และไม่ทำให้หน้าเว็บช้าหรือพัง ถ้าบันทึกไม่สำเร็จจะเงียบไว้

import { useEffect } from "react";
import { useLocation } from "react-router-dom"; 
import { supabase } from "./supabaseClient";

const SESSION_KEY = "activitySessionId";
const DEDUPE_MS = 2000; // กันบันทึกซ้ำ (action + target เดิม) ภายใน 2 วินาที
const recent = new Map();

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

/**
 * บันทึกกิจกรรมหนึ่งรายการ
 * @param {string} action  ชื่อเหตุการณ์ เช่น "login_success", "course_enroll"
 * @param {object} [opts]
 * @param {string} [opts.target]    เป้าหมาย เช่น id วิชา / path หน้า
 * @param {object} [opts.meta]      รายละเอียดเพิ่มเติม (อย่าใส่รหัสผ่านหรือข้อมูลส่วนตัวที่ไม่จำเป็น)
 * @param {object} [opts.user]      ระบุผู้ใช้เอง (ใช้ตอนล็อกอิน/ล็อกเอาต์ที่ localStorage ยังไม่พร้อม)
 */
export function logActivity(action, { target = null, meta = {}, user = null } = {}) {
  try {
    const key = `${action}|${target ?? ""}`;
    const now = Date.now();
    if (recent.get(key) && now - recent.get(key) < DEDUPE_MS) return;
    recent.set(key, now);

    const row = {
      // ถ้าระบุ user เอง จะใช้ค่านั้นแทนทั้งหมด (ไม่ปะปนกับข้อมูลของคนที่ล็อกอินอยู่)
      ...(user
        ? { username: null, display_name: null, role: "guest", major: null, level: null, ...user }
        : currentUser()),
      action: String(action).slice(0, 64),
      target: target == null ? null : String(target).slice(0, 300),
      meta,
      session_id: getSessionId(),
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 250) : null,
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

/** บันทึกการเปิดหน้าทุกครั้งที่เปลี่ยนเส้นทาง */
export function usePageViewLogger() {
  const { pathname } = useLocation();
  useEffect(() => {
    logActivity("page_view", { target: pathname });
  }, [pathname]);
}

/** วางไว้ใน <BrowserRouter> หนึ่งครั้ง เพื่อบันทึกการเปิดหน้าของทุกคน */
export function ActivityTracker() {
  usePageViewLogger();
  return null;
}