// src/activityLog.js
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "./supabaseClient";

const SESSION_KEY = "activitySessionId";
const DEDUPE_MS = 2000;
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

export function logActivity(action, { target = null, meta = {}, user = null } = {}) {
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

/**
 * บันทึกเวลาตอนเข้าหน้า และบันทึกเวลาที่อยู่บนหน้านั้นตอนออกจากหน้า/เปลี่ยนหน้า/ซ่อนแท็บ
 * (หากไม่อยากเก็บรายหน้าเลย ให้ถอด <ActivityTracker /> ออก แล้วเรียก logActivity เฉพาะตอน login / logout)
 */
export function usePageDurationLogger() {
  const { pathname } = useLocation();
  const enteredAtRef = useRef(Date.now());
  const currentPathRef = useRef(pathname);

  useEffect(() => {
    const flushExit = (pathToFlush) => {
      const durationSec = Math.round((Date.now() - enteredAtRef.current) / 1000);
      if (durationSec >= 1) {
        logActivity("page_exit", {
          target: pathToFlush,
          meta: { duration_sec: durationSec },
        });
      }
    };

    // บันทึกเวลาออกจากหน้าก่อนหน้าเมื่อเปลี่ยน route
    if (currentPathRef.current !== pathname) {
      flushExit(currentPathRef.current);
      currentPathRef.current = pathname;
      enteredAtRef.current = Date.now();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushExit(currentPathRef.current);
      } else if (document.visibilityState === "visible") {
        enteredAtRef.current = Date.now();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [pathname]);
}

export function ActivityTracker() {
  usePageDurationLogger();
  return null;
}