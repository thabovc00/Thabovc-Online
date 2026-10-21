/* ExamFinal.jsx */
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import { supabase } from "./supabaseClient";
import Swal from "sweetalert2";

const BRANCH_STRUCTURE = [
  { branch: "ช่างยนต์", icon: "⚙", years: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1", "ปวส.2"] },
  { branch: "ช่างไฟฟ้ากำลัง", icon: "⚡", years: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1"] },
  { branch: "การจัดการธุรกิจสถานพยาบาล", icon: "🏥", years: ["ปวช.1", "ปวช.2"] },
  { branch: "การบัญชี", icon: "📊", years: ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1"] },
  { branch: "เทคโนโลยีธุรกิจดิจิทัล", icon: "💻", years: ["ปวช.1", "ปวช.2"] },
];

const PRIMARY_COLOR = "#E99A16";

export default function ExamFinal() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // ฟอร์มสำหรับเพิ่มรายวิชาใหม่
  const [newSubject, setNewSubject] = useState("");
  const [newLink, setNewLink] = useState("");

  // สถานะสำหรับการแก้ไขแบบ Inline
  const [editingId, setEditingId] = useState(null);
  const [editSubject, setEditSubject] = useState("");
  const [editLink, setEditLink] = useState("");

  const userRole = localStorage.getItem("userRole") || "student";
  const isTeacher = userRole === "teacher";

  const fetchExams = useCallback(async () => {
    if (!selectedBranch || !selectedYear) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("exam_final")
        .select("*")
        .eq("branch", selectedBranch)
        .eq("year", selectedYear)
        .order("id", { ascending: true });

      if (error) throw error;
      setExams(data || []);
    } catch (err) {
      console.error("Error fetching exams:", err.message);
      Swal.fire({ icon: "error", title: "โหลดข้อมูลไม่สำเร็จ", text: "กรุณาลองใหม่อีกครั้ง", confirmButtonColor: PRIMARY_COLOR });
    } finally {
      setLoading(false);
    }
  }, [selectedBranch, selectedYear]);

  useEffect(() => {
    if (step === 3) fetchExams();
  }, [step, fetchExams]);

  // ฟังก์ชันเพิ่มวิชาใหม่
  const handleAddSubject = async (e) => {
    e.preventDefault();
    if (!isTeacher) return;

    const cleanSubject = newSubject.trim();
    let cleanLink = newLink.trim();

    if (!cleanSubject || !cleanLink) {
      Swal.fire({ icon: "warning", title: "กรอกข้อมูลไม่ครบ", text: "กรุณาระบุชื่อวิชาและลิงก์ข้อสอบ", confirmButtonColor: PRIMARY_COLOR });
      return;
    }

    if (!/^https?:\/\//i.test(cleanLink)) cleanLink = `https://${cleanLink}`;

    try {
      setSaving(true);
      const { error } = await supabase.from("exam_final").insert([{
        branch: selectedBranch,
        year: selectedYear,
        subject_name: cleanSubject,
        link: cleanLink,
      }]);

      if (error) throw error;

      await Swal.fire({ icon: "success", title: "เพิ่มข้อสอบเรียบร้อย", timer: 1200, showConfirmButton: false });
      setNewSubject("");
      setNewLink("");
      fetchExams();
    } catch (err) {
      Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: err.message, confirmButtonColor: PRIMARY_COLOR });
    } finally {
      setSaving(false);
    }
  };

  // เปิดโหมดแก้ไข Inline
  const startEditing = (item) => {
    setEditingId(item.id);
    setEditSubject(item.subject_name);
    setEditLink(item.link);
  };

  // ยกเลิกการแก้ไข Inline
  const cancelEditing = () => {
    setEditingId(null);
    setEditSubject("");
    setEditLink("");
  };

  // บันทึกการแก้ไข Inline
  const handleUpdateSubject = async (e, id) => {
    e.preventDefault();
    if (!isTeacher) return;

    const cleanSubject = editSubject.trim();
    let cleanLink = editLink.trim();

    if (!cleanSubject || !cleanLink) {
      Swal.fire({ icon: "warning", title: "กรอกข้อมูลไม่ครบ", text: "กรุณาระบุชื่อวิชาและลิงก์ข้อสอบ", confirmButtonColor: PRIMARY_COLOR });
      return;
    }

    if (!/^https?:\/\//i.test(cleanLink)) cleanLink = `https://${cleanLink}`;

    try {
      setSaving(true);
      const { error } = await supabase
        .from("exam_final")
        .update({ subject_name: cleanSubject, link: cleanLink })
        .eq("id", id);

      if (error) throw error;

      await Swal.fire({ icon: "success", title: "แก้ไขข้อมูลเรียบร้อย", timer: 1200, showConfirmButton: false });
      cancelEditing();
      fetchExams();
    } catch (err) {
      Swal.fire({ icon: "error", title: "แก้ไขไม่สำเร็จ", text: err.message, confirmButtonColor: PRIMARY_COLOR });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!isTeacher) return;
    const result = await Swal.fire({
      title: "ยืนยันการลบ?",
      text: "รายการข้อสอบนี้จะถูกลบออกจากระบบ",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#DC2626",
      confirmButtonText: "ลบ",
      cancelButtonText: "ยกเลิก",
    });

    if (!result.isConfirmed) return;
    try {
      const { error } = await supabase.from("exam_final").delete().eq("id", id);
      if (error) throw error;
      fetchExams();
    } catch (err) {
      Swal.fire({ icon: "error", title: "ลบไม่สำเร็จ", confirmButtonColor: PRIMARY_COLOR });
    }
  };

  const currentBranchData = BRANCH_STRUCTURE.find((b) => b.branch === selectedBranch);

  return (
    <div className="exam-app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

        .exam-app {
          min-height: 100vh;
          background: #f8fafc;
          font-family: 'Plus Jakarta Sans', 'Sarabun', sans-serif;
          color: #1e293b;
        }

        .exam-container {
          max-width: 800px;
          margin: 0 auto;
          padding: 24px 16px;
        }

        .exam-header {
          background: #ffffff;
          border-bottom: 1px solid #e2e8f0;
          padding: 20px 0;
          box-shadow: 0 1px 3px rgba(0,0,0,0.02);
        }

        .breadcrumb {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          color: #64748b;
          margin-bottom: 8px;
        }

        .breadcrumb button {
          background: none;
          border: none;
          color: #3b82f6;
          cursor: pointer;
          font-weight: 500;
          padding: 0;
        }

        .exam-title-area {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .exam-title {
          font-size: 22px;
          font-weight: 700;
          color: #0f172a;
          margin: 0;
        }

        .selection-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 14px;
          margin-top: 20px;
        }

        .selection-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 20px;
          display: flex;
          align-items: center;
          gap: 16px;
          cursor: pointer;
          transition: all 0.2s ease;
          box-shadow: 0 1px 2px rgba(0,0,0,0.04);
        }

        .selection-card:hover {
          border-color: ${PRIMARY_COLOR};
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(233, 154, 22, 0.1);
        }

        .card-icon {
          width: 48px;
          height: 48px;
          border-radius: 10px;
          background: #fffbeb;
          color: ${PRIMARY_COLOR};
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 22px;
          flex-shrink: 0;
        }

        .card-info h3 {
          margin: 0 0 4px 0;
          font-size: 15px;
          font-weight: 600;
          color: #1e293b;
        }

        .card-info span {
          font-size: 12px;
          color: #64748b;
        }

        .exam-form-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 20px;
          margin-bottom: 24px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.02);
        }

        .form-group {
          margin-bottom: 12px;
        }

        .form-group label {
          display: block;
          font-size: 13px;
          font-weight: 600;
          color: #475569;
          margin-bottom: 4px;
        }

        .form-group input {
          width: 100%;
          padding: 8px 12px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s;
          box-sizing: border-box;
        }

        .form-group input:focus {
          border-color: ${PRIMARY_COLOR};
          box-shadow: 0 0 0 3px rgba(233, 154, 22, 0.15);
        }

        .exam-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .exam-item {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 18px 20px;
          transition: box-shadow 0.2s, border-color 0.2s;
        }

        .exam-item.editing {
          border-color: ${PRIMARY_COLOR};
          background: #fffdfa;
        }

        .exam-item-content {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
        }

        .exam-details h4 {
          margin: 0 0 6px 0;
          font-size: 16px;
          font-weight: 600;
          color: #0f172a;
        }

        .exam-link-text {
          font-size: 12px;
          color: #64748b;
          word-break: break-all;
        }

        .exam-actions {
          display: flex;
          gap: 8px;
          flex-shrink: 0;
        }

        .btn {
          padding: 8px 16px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          border: none;
          transition: background 0.2s, opacity 0.2s;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .btn-sm {
          padding: 6px 12px;
          font-size: 12px;
        }

        .btn-primary {
          background: ${PRIMARY_COLOR};
          color: white;
        }
        .btn-primary:hover { opacity: 0.9; }

        .btn-secondary {
          background: #f1f5f9;
          color: #475569;
        }
        .btn-secondary:hover { background: #e2e8f0; }

        .btn-danger {
          background: #fef2f2;
          color: #dc2626;
        }
        .btn-danger:hover { background: #fee2e2; }

        .empty-state {
          text-align: center;
          padding: 40px 20px;
          color: #64748b;
          background: #ffffff;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
        }

        @media (max-width: 640px) {
          .exam-item-content {
            flex-direction: column;
            align-items: flex-start;
          }
          .exam-actions {
            width: 100%;
            justify-content: flex-end;
          }
        }
      `}</style>

      <Navbar />

      <div className="exam-header">
        <div className="exam-container">
          <div className="breadcrumb">
            <button onClick={() => { setStep(1); setSelectedBranch(null); setSelectedYear(null); cancelEditing(); }}>หน้าแรก</button>
            {step > 1 && (
              <>
                <span>/</span>
                <button onClick={() => { setStep(2); setSelectedYear(null); cancelEditing(); }}>{selectedBranch}</button>
              </>
            )}
            {step > 2 && (
              <>
                <span>/</span>
                <span>{selectedYear}</span>
              </>
            )}
          </div>
          <div className="exam-title-area">
            <h1 className="exam-title">
              {step === 1 && "เลือกสาขาวิชาสอบปลายภาค"}
              {step === 2 && `สาขา: ${selectedBranch}`}
              {step === 3 && `ระดับชั้น: ${selectedYear}`}
            </h1>
          </div>
        </div>
      </div>

      <div className="exam-container">
        {step === 1 && (
          <div className="selection-grid">
            {BRANCH_STRUCTURE.map((item) => (
              <div
                key={item.branch}
                className="selection-card"
                onClick={() => { setSelectedBranch(item.branch); setStep(2); }}
              >
                <div className="card-icon">{item.icon}</div>
                <div className="card-info">
                  <h3>{item.branch}</h3>
                  <span>{item.years.length} ระดับชั้น</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {step === 2 && currentBranchData && (
          <div className="selection-grid">
            {currentBranchData.years.map((year) => (
              <div
                key={year}
                className="selection-card"
                onClick={() => { setSelectedYear(year); setStep(3); }}
              >
                <div className="card-icon">📚</div>
                <div className="card-info">
                  <h3>{year}</h3>
                  <span>คลิกเพื่อดูข้อสอบ</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {step === 3 && (
          <>
            {/* ฟอร์มสำหรับเพิ่มรายวิชาใหม่ */}
            {isTeacher && (
              <div className="exam-form-card">
                <h3 style={{ margin: "0 0 12px 0", fontSize: "15px" }}>➕ เพิ่มรายวิชาสอบใหม่</h3>
                <form onSubmit={handleAddSubject}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <div className="form-group">
                      <label>ชื่อรายวิชา</label>
                      <input
                        type="text"
                        placeholder="เช่น การเขียนโปรแกรม"
                        value={newSubject}
                        onChange={(e) => setNewSubject(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>ลิงก์ข้อสอบ (URL)</label>
                      <input
                        type="text"
                        placeholder="https://..."
                        value={newLink}
                        onChange={(e) => setNewLink(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? "กำลังบันทึก..." : "+ เพิ่มข้อสอบ"}
                  </button>
                </form>
              </div>
            )}

            {/* รายการข้อสอบ */}
            <div className="exam-list">
              {loading ? (
                <div className="empty-state">กำลังโหลดข้อมูล...</div>
              ) : exams.length === 0 ? (
                <div className="empty-state">
                  <p style={{ margin: 0, fontWeight: 500 }}>ยังไม่มีรายการข้อสอบในระดับชั้นนี้</p>
                </div>
              ) : (
                exams.map((item) => {
                  const isEditingThis = editingId === item.id;

                  return (
                    <div key={item.id} className={`exam-item ${isEditingThis ? "editing" : ""}`}>
                      {isEditingThis ? (
                        /* แบบฟอร์มแก้ไข Inline */
                        <form onSubmit={(e) => handleUpdateSubject(e, item.id)}>
                          <div className="form-group">
                            <label>แก้ไขชื่อรายวิชา</label>
                            <input
                              type="text"
                              value={editSubject}
                              onChange={(e) => setEditSubject(e.target.value)}
                              required
                            />
                          </div>
                          <div className="form-group">
                            <label>แก้ไขลิงก์ข้อสอบ</label>
                            <input
                              type="text"
                              value={editLink}
                              onChange={(e) => setEditLink(e.target.value)}
                              required
                            />
                          </div>
                          <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                              {saving ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
                            </button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={cancelEditing} disabled={saving}>
                              ยกเลิก
                            </button>
                          </div>
                        </form>
                      ) : (
                        /* การแสดงผลปกติ */
                        <div className="exam-item-content">
                          <div className="exam-details">
                            <h4>{item.subject_name}</h4>
                            <div className="exam-link-text">{item.link}</div>
                          </div>
                          <div className="exam-actions">
                            <a className="btn btn-primary btn-sm" href={item.link} target="_blank" rel="noreferrer">
                              เข้าสอบ ↗
                            </a>
                            {isTeacher && (
                              <>
                                <button className="btn btn-secondary btn-sm" onClick={() => startEditing(item)}>
                                  แก้ไข
                                </button>
                                <button className="btn btn-danger btn-sm" onClick={() => handleDelete(item.id)}>
                                  ลบ
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}