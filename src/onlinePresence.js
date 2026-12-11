/* eslint-disable react-hooks/set-state-in-effect */
// src/onlinePresence.js
// นับผู้ที่กำลังเปิดเว็บอยู่ตอนนี้ด้วย Supabase Realtime Presence
// ไม่เขียนลงฐานข้อมูล จึงไม่เพิ่มขนาดตารางใด ๆ
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

const CHANNEL_NAME = "online-users";

// ช่องเชื่อมต่อใช้ร่วมกันทั้งแอป (หลายคอมโพเนนต์เรียก hook พร้อมกันได้ ไม่เปิดซ้ำ)
let channel = null;
let subscribers = 0;
let currentCount = null; // null = ยังไม่ได้ข้อมูลจากเซิร์ฟเวอร์
let stopTimer = null;
const listeners = new Set();

// 1 แท็บ = 1 คน (id เก็บใน sessionStorage จึงไม่ซ้ำกันระหว่างแท็บ)
function getClientId() {
  try {
    let id = sessionStorage.getItem("presenceClientId");
    if (!id) {
      id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      sessionStorage.setItem("presenceClientId", id);
    }
    return id;
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

function start() {
  const ch = supabase.channel(CHANNEL_NAME, {
    config: { presence: { key: getClientId() } },
  });
  channel = ch;

  ch.on("presence", { event: "sync" }, () => {
    currentCount = Object.keys(ch.presenceState()).length;
    listeners.forEach((fn) => fn(currentCount));
  }).subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      await ch.track({ online_at: new Date().toISOString() });
    }
  });
}

function stop() {
  stopTimer = null;
  if (channel) {
    supabase.removeChannel(channel);
    channel = null;
    currentCount = null;
  }
}

/** คืนจำนวนผู้ใช้ออนไลน์ (null ระหว่างที่ยังเชื่อมต่อไม่เสร็จ) */
export function useOnlineCount() {
  const [count, setCount] = useState(currentCount);

  useEffect(() => {
    listeners.add(setCount);
    subscribers += 1;

    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (!channel) start();
    setCount(currentCount);

    return () => {
      listeners.delete(setCount);
      subscribers -= 1;
      // หน่วงการปิดเล็กน้อย กันเปิด-ปิดซ้ำตอนเปลี่ยนหน้า / React StrictMode
      if (subscribers === 0) stopTimer = setTimeout(stop, 500);
    };
  }, []);

  return count;
}

/** วางใน App.jsx เพื่อให้นับทุกคนที่เปิดเว็บอยู่ ไม่ว่าอยู่หน้าไหน */
export function PresenceTracker() {
  useOnlineCount();
  return null;
}