/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

/* ───────── ตัวช่วยกลางเรื่อง "เปิด/ปิดการสอบ" (ใช้ร่วมกันทุกหน้า) ─────────
 *
 * คอลัมน์ในตาราง exam_midterm / exam_final:
 *   is_enabled  boolean      สวิตช์ของครู (false = ปิดทันที ชนะเวลาที่ตั้งไว้เสมอ)
 *   opens_at    timestamptz  เวลาเปิดสอบ  (ว่าง = เปิดทันที)
 *   closes_at   timestamptz  เวลาปิดสอบ  (ว่าง = ไม่กำหนดเวลาปิด)
 *
 * ถ้ายังไม่ได้เพิ่มคอลัมน์ (ค่าเป็น undefined) จะถือว่า "เปิดสอบอยู่" เหมือนเดิม
 */

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000; // ไทย UTC+7 (ไม่มีเวลาออมแสง)

export const EXAM_STATUS_STYLE = {
  open:     { icon: "🟢", color: "#047857" },
  upcoming: { icon: "🟡", color: "#b45309" },
  closed:   { icon: "⚪", color: "#64748b" },
  disabled: { icon: "⛔", color: "#b91c1c" },
};

// แสดงวันเวลาแบบไทย เสมอตามเขตเวลาประเทศไทย ไม่ขึ้นกับเครื่องผู้ใช้
export function formatThaiDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const text = d.toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${text} น.`;
}

// ค่าจาก <input type="datetime-local"> (เวลาไทย) → ISO สำหรับบันทึกลงฐานข้อมูล (ว่าง = null)
export function fromLocalInputValue(value) {
  if (!value) return null;
  const d = new Date(`${value}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// ISO จากฐานข้อมูล → ค่าใส่ <input type="datetime-local"> (เวลาไทย)
export function toLocalInputValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 16);
}

/**
 * ตัดสินสถานะของข้อสอบหนึ่งรายการ
 * ลำดับ: ครูปิดด้วยสวิตช์ → ยังไม่ถึงเวลาเปิด → เลยเวลาปิด → เปิดสอบอยู่
 * @param {object} item  แถวจาก exam_midterm / exam_final
 * @param {number} nowMs เวลาปัจจุบัน (ใช้จาก useServerNow)
 * @returns {{state: "open"|"upcoming"|"closed"|"disabled", label: string, detail: string}}
 */
export function getExamStatus(item, nowMs) {
  const enabled = item?.is_enabled !== false;
  const opensAt = item?.opens_at ? new Date(item.opens_at).getTime() : null;
  const closesAt = item?.closes_at ? new Date(item.closes_at).getTime() : null;

  if (!enabled) {
    return { state: "disabled", label: "ปิดการสอบ", detail: "ครูปิดการสอบวิชานี้ชั่วคราว" };
  }
  if (opensAt && nowMs < opensAt) {
    return { state: "upcoming", label: "ยังไม่เปิดสอบ", detail: `เปิดสอบ ${formatThaiDateTime(item.opens_at)}` };
  }
  if (closesAt && nowMs >= closesAt) {
    return { state: "closed", label: "หมดเวลาสอบแล้ว", detail: `ปิดเมื่อ ${formatThaiDateTime(item.closes_at)}` };
  }
  return {
    state: "open",
    label: "เปิดสอบอยู่",
    detail: closesAt ? `ปิดสอบ ${formatThaiDateTime(item.closes_at)}` : "ไม่กำหนดเวลาปิด",
  };
}

/**
 * เวลาปัจจุบัน (ms) ที่ซิงก์กับเซิร์ฟเวอร์ Supabase และอัปเดตเองทุก tickMs
 * → ปุ่มเข้าสอบเปลี่ยนสถานะเองเมื่อถึงเวลา และแก้เวลาเครื่องเพื่อเข้าสอบก่อนไม่ได้
 * ต้องมีฟังก์ชัน server_now() ในฐานข้อมูล ถ้าไม่มีจะใช้เวลาเครื่องแทน
 */
export function useServerNow(tickMs = 10000) {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;

    const sync = async () => {
      try {
        const t0 = Date.now();
        const { data, error } = await supabase.rpc("server_now");
        if (error || !data) return;
        const t1 = Date.now();
        const serverMs = new Date(data).getTime();
        if (!cancelled && !Number.isNaN(serverMs)) {
          setOffset(serverMs - (t0 + t1) / 2); // ชดเชยเวลาที่ใช้ในการเรียก
        }
      } catch {
        // เรียกไม่ได้: ใช้เวลาเครื่องแทน
      }
    };

    sync();
    const resync = setInterval(sync, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(resync);
    };
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now() + offset);
    tick();
    const id = setInterval(tick, tickMs);
    return () => clearInterval(id);
  }, [offset, tickMs]);

  return now;
}