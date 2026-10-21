/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";

const BUCKET = "schedules";
const MAX_SIZE_MB = 5;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];

// key ใช้ตั้งชื่อโฟลเดอร์ใน Storage (ต้องเป็นภาษาอังกฤษ เพราะชื่อไฟล์ภาษาไทยอาจใช้ไม่ได้)
const LEVELS = [
  { id: "ปวช.1", key: "vc1" },
  { id: "ปวช.2", key: "vc2" },
  { id: "ปวช.3", key: "vc3" },
  { id: "ปวส.1", key: "hvc1" },
  { id: "ปวส.2", key: "hvc2" },
];

// ค่าที่ใช้เก็บ = userMajor ของนักเรียน (ชุดเดียวกับ majorTranslations ใน ProfilePage)
// ถ้ามีสาขาอื่นเพิ่ม ให้เติมที่นี่ โดยใช้ค่าเดียวกับที่นักเรียนสาขานั้นเก็บใน userMajor
const MAJORS = {
  all: "ทุกสาขา (ใช้กับทุกสาขาในชั้นนี้)",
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

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "";

export default function ScheduleManager() {
  const navigate = useNavigate();
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const username = localStorage.getItem("userName") || "";

  // ครูที่ล็อกอินทุกคนอัปโหลดตารางเรียนได้ (ตรงกับปุ่ม "เพิ่มตารางเรียน" ใน TeacherProfilePage)
  const canManage =
    isLoggedIn &&
    (localStorage.getItem("userRole") === "teacher" ||
      username === "saywang01" ||
      localStorage.getItem("userEmail") === "admin@thabovc.ac.th");

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState(LEVELS[0].id);
  const [major, setMajor] = useState("all");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("class_schedules")
        .select("*")
        .order("level")
        .order("major");
      if (error) throw error;
      setRows(data || []);
    } catch (err) {
      Swal.fire("โหลดข้อมูลไม่สำเร็จ", err.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    if (canManage) load();
  }, [isLoggedIn, canManage, navigate, load]);

  // คืนหน่วยความจำของรูปตัวอย่างเมื่อเปลี่ยนรูป/ออกจากหน้า
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const handleFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) { setFile(null); setPreview(""); return; }

    if (!ALLOWED_TYPES.includes(f.type)) {
      Swal.fire("ไฟล์ไม่รองรับ", "กรุณาเลือกรูป PNG, JPG หรือ WEBP", "warning");
      e.target.value = "";
      return;
    }
    if (f.size > MAX_SIZE_MB * 1024 * 1024) {
      Swal.fire("ไฟล์ใหญ่เกินไป", `ขนาดไฟล์ต้องไม่เกิน ${MAX_SIZE_MB} MB`, "warning");
      e.target.value = "";
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const handleUpload = async () => {
    if (!file) {
      Swal.fire("ยังไม่ได้เลือกรูป", "กรุณาเลือกไฟล์รูปตารางเรียนก่อน", "info");
      return;
    }

    const levelKey = LEVELS.find((l) => l.id === level).key;
    const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const path = `${levelKey}/${major}-${Date.now()}.${ext}`; // ชื่อไม่ซ้ำ ไม่ติดแคชรูปเก่า
    const existing = rows.find((r) => r.level === level && r.major === major);

    try {
      setUploading(true);

      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type, cacheControl: "3600" });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);

      const { error: dbErr } = await supabase.from("class_schedules").upsert(
        {
          level,
          major,
          image_url: pub.publicUrl,
          storage_path: path,
          updated_by: username,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "level,major" }
      );
      if (dbErr) {
        await supabase.storage.from(BUCKET).remove([path]); // เก็บกวาดไฟล์ที่อัปโหลดไปแล้ว
        throw dbErr;
      }

      // ลบรูปเก่าของชั้น/สาขาเดียวกัน
      if (existing?.storage_path) {
        await supabase.storage.from(BUCKET).remove([existing.storage_path]);
      }

      setFile(null);
      setPreview("");
      const input = document.getElementById("schedule-file-input");
      if (input) input.value = "";

      Swal.fire({
        icon: "success",
        title: "อัปโหลดตารางเรียนสำเร็จ",
        text: `${level} · ${MAJORS[major] || major}`,
        timer: 1800,
        showConfirmButton: false,
      });
      load();
    } catch (err) {
      Swal.fire("อัปโหลดไม่สำเร็จ", err.message, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (row) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "ลบตารางเรียนนี้?",
      text: `${row.level} · ${MAJORS[row.major] || row.major} นักเรียนจะไม่เห็นตารางนี้อีก`,
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, ลบเลย",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    try {
      const { error } = await supabase.from("class_schedules").delete().eq("id", row.id);
      if (error) throw error;
      if (row.storage_path) await supabase.storage.from(BUCKET).remove([row.storage_path]);
      Swal.fire({ icon: "success", title: "ลบแล้ว", timer: 1200, showConfirmButton: false });
      load();
    } catch (err) {
      Swal.fire("ลบไม่สำเร็จ", err.message, "error");
    }
  };

  if (!canManage) {
    return (
      <>
        <Navbar />
        <div style={{ maxWidth: 520, margin: "80px auto", padding: 24, textAlign: "center" }}>
          <span style={{ fontSize: 44, display: "block", marginBottom: 12 }}>🔒</span>
          <h2 style={{ fontSize: 18, color: "#1e293b", margin: "0 0 8px" }}>ไม่มีสิทธิ์เข้าหน้านี้</h2>
          <p style={{ fontSize: 14, color: "#64748b", margin: "0 0 18px" }}>หน้านี้สำหรับผู้ดูแลตารางเรียนเท่านั้น</p>
          <button
            onClick={() => navigate(-1)}
            style={{ background: "#2563eb", color: "#fff", border: "none", padding: "10px 22px", borderRadius: 10, fontWeight: 600, cursor: "pointer" }}
          >
            ← ย้อนกลับ
          </button>
        </div>
      </>
    );
  }

  const fieldLabel = { display: "block", fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 6 };
  const fieldInput = { width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 14, background: "#fff", fontFamily: "inherit" };

  return (
    <>
      <Navbar />
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "28px 16px 60px", fontFamily: "'Sarabun', sans-serif" }}>
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1e293b", margin: "0 0 4px" }}>📅 จัดการตารางเรียน</h1>
          <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
            อัปโหลดรูปตารางเรียนให้นักเรียนแต่ละชั้น นักเรียนกด "ดูตารางเรียนของฉัน" ในหน้าโปรไฟล์แล้วจะเห็นรูปล่าสุดทันที
          </p>
        </div>

        {/* ── ฟอร์มอัปโหลด ── */}
        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 16, padding: 20, marginBottom: 28 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, color: "#1e293b", margin: "0 0 14px" }}>⬆️ อัปโหลดตารางเรียนใหม่</h2>

          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 14 }}>
            <div style={{ flex: "1 1 200px" }}>
              <label style={fieldLabel}>ระดับชั้น</label>
              <select value={level} onChange={(e) => setLevel(e.target.value)} style={fieldInput}>
                {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.id}</option>)}
              </select>
            </div>
            <div style={{ flex: "2 1 260px" }}>
              <label style={fieldLabel}>สาขาวิชา</label>
              <select value={major} onChange={(e) => setMajor(e.target.value)} style={fieldInput}>
                {Object.entries(MAJORS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={fieldLabel}>ไฟล์รูปตารางเรียน (PNG / JPG / WEBP ไม่เกิน {MAX_SIZE_MB} MB)</label>
            <input id="schedule-file-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} style={{ ...fieldInput, padding: 8 }} />
          </div>

          {preview && (
            <img src={preview} alt="ตัวอย่างตารางเรียน" style={{ display: "block", maxWidth: "100%", maxHeight: 260, objectFit: "contain", borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 14 }} />
          )}

          {rows.some((r) => r.level === level && r.major === major) && (
            <p style={{ fontSize: 12, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "8px 12px", margin: "0 0 14px" }}>
              ⚠️ ชั้นและสาขานี้มีตารางอยู่แล้ว การอัปโหลดจะแทนที่รูปเดิม
            </p>
          )}

          <button
            onClick={handleUpload}
            disabled={uploading || !file}
            style={{
              width: "100%", padding: "12px", borderRadius: 12, border: "none",
              background: "#16a34a", color: "#fff", fontSize: 15, fontWeight: 700,
              cursor: uploading ? "wait" : !file ? "not-allowed" : "pointer",
              opacity: uploading || !file ? 0.6 : 1,
            }}
          >
            {uploading ? "⏳ กำลังอัปโหลด..." : "💾 อัปโหลดและบันทึก"}
          </button>
        </section>

        {/* ── รายการตารางที่มีอยู่ ── */}
        <h2 style={{ fontSize: 15, fontWeight: 700, color: "#1e293b", margin: "0 0 12px" }}>📚 ตารางเรียนที่อัปโหลดแล้ว</h2>

        {loading ? (
          <p style={{ textAlign: "center", color: "#64748b", padding: 30 }}>กำลังโหลด...</p>
        ) : (
          LEVELS.map((lv) => {
            const items = rows.filter((r) => r.level === lv.id);
            return (
              <div key={lv.id} style={{ marginBottom: 18 }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: "#334155", margin: "0 0 8px" }}>
                  {lv.id} <span style={{ color: "#94a3b8", fontWeight: 600 }}>({items.length})</span>
                </h3>

                {items.length === 0 ? (
                  <p style={{ fontSize: 13, color: "#94a3b8", background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: 10, padding: "12px 14px", margin: 0 }}>
                    ยังไม่มีตารางเรียนของชั้นนี้
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {items.map((row) => (
                      <div key={row.id} style={{ display: "flex", alignItems: "center", gap: 14, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12, flexWrap: "wrap" }}>
                        <img
                          src={row.image_url}
                          alt={`ตารางเรียน ${row.level}`}
                          onClick={() => window.open(row.image_url, "_blank")}
                          style={{ width: 96, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid #e2e8f0", cursor: "pointer", flexShrink: 0 }}
                        />
                        <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: "#1e293b" }}>{MAJORS[row.major] || row.major}</div>
                          <div style={{ fontSize: 12, color: "#94a3b8" }}>อัปเดต {formatDate(row.updated_at)}{row.updated_by ? ` · โดย ${row.updated_by}` : ""}</div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            onClick={() => window.open(row.image_url, "_blank")}
                            style={{ padding: "7px 14px", borderRadius: 8, border: "1px solid #bfdbfe", background: "#eff6ff", color: "#2563eb", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                          >
                            🔍 ดูรูปเต็ม
                          </button>
                          <button
                            onClick={() => handleDelete(row)}
                            style={{ padding: "7px 14px", borderRadius: 8, border: "1px solid #fecaca", background: "#fef2f2", color: "#ef4444", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                          >
                            🗑️ ลบ
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );
}