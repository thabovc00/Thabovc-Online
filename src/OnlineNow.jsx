// src/OnlineNow.jsx
// ป้าย "ออนไลน์ N" ใช้ซ้ำได้ทุกหน้า วางไว้ใน element ที่เป็น position: relative
// (เช่น ส่วน hero) ป้ายจะลอยอยู่มุมขวาบนของ element นั้น
//   variant="light"  สำหรับพื้นหลังสีอ่อน
//   variant="dark"   สำหรับพื้นหลังสีเข้ม/ไล่สี
import { useOnlineCount } from "./onlinePresence";

export default function OnlineNow({ variant = "light" }) {
  const count = useOnlineCount();
  if (count === null) return null;

  return (
    <>
      <style>{`
        .on-badge {
          position: absolute;
          top: 14px;
          right: 16px;
          z-index: 3;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 3px 11px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 600;
          line-height: 1.6;
          font-family: inherit;
        }
        .on-badge--light {
          background: rgba(255,255,255,.85);
          border: 1px solid rgba(255,255,255,.95);
          box-shadow: 0 4px 14px rgba(59,130,246,.10);
          color: #174581;
        }
        .on-badge--dark {
          background: rgba(255,255,255,.16);
          border: 1px solid rgba(255,255,255,.35);
          color: #fff;
        }
        .on-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #22c55e;
          animation: onPulse 2s infinite;
        }
        @keyframes onPulse {
          0%   { box-shadow: 0 0 0 0 rgba(34,197,94,.55); }
          70%  { box-shadow: 0 0 0 7px rgba(34,197,94,0); }
          100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); }
        }
        @media (max-width: 600px) {
          .on-badge { top: 8px; right: 10px; padding: 1px 9px; font-size: 10px; gap: 5px; }
          .on-dot { width: 7px; height: 7px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .on-dot { animation: none; }
        }
      `}</style>
      <div
        className={`on-badge on-badge--${variant}`}
        title="จำนวนผู้ที่กำลังใช้งานเว็บอยู่ตอนนี้"
      >
        <span className="on-dot" />
        ออนไลน์ {Math.max(count, 1)}
      </div>
    </>
  );
}