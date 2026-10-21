/* ExamMidterm.jsx */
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

const PRIMARY_COLOR = "#0284c7"; // สีฟ้าสำหรับกลางภาค

export default function ExamMidterm() {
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
        .from("exam_midterm")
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
      const { error } = await supabase.from("exam_midterm").insert([{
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
        .from("exam_midterm")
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
      const { error } = await supabase.from("exam_midterm").delete().eq("id", id);
      if (error) throw error;
      fetchExams();
    } catch (err) {
      Swal.fire({ icon: "error", title: "ลบไม่สำเร็จ", confirmButtonColor: PRIMARY_COLOR });
    }
  };

  const handleBack = () => {
    if (step === 3) {
      setStep(2);
      setSelectedYear(null);
      cancelEditing();
    } else if (step === 2) {
      setStep(1);
      setSelectedBranch(null);
    } else {
      navigate("/");
    }
  };

  const currentBranchData = BRANCH_STRUCTURE.find((b) => b.branch === selectedBranch);

  return (
    <div className="exam-app">
      <style>{`
  /* ดึงฟอนต์ Prompt (อ่านง่าย เด่น มีหัวชัดเจน) และ Sarabun มาใช้งาน */
  @import url('https://fonts.googleapis.com/css2?family=Prompt:wght@400;500;600;700&family=Sarabun:wght@400;500;600;700&display=swap');

  .exam-app {
    min-height: 100vh;
    background: #f1f5f9; /* ปรับพื้นหลังให้อ่อนลงเล็กน้อยเพื่อให้การ์ดสีขาวลอยเด่นขึ้น */
    font-family: 'Prompt', 'Sarabun', sans-serif;
    color: #0f172a;
    -webkit-font-smoothing: antialiased;
  }

  .exam-container {
    max-width: 800px;
    margin: 0 auto;
    padding: 16px;
  }

  /* Header สไตล์มือถือ */
  .exam-header {
    background: #ffffff;
    border-bottom: 2px solid #e2e8f0;
    padding: 12px 0;
    position: sticky;
    top: 0;
    z-index: 100;
    box-shadow: 0 2px 10px rgba(0,0,0,0.05);
  }

  .mobile-nav-bar {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  /* ปุ่มย้อนกลับสไตล์มือถือที่ชัดเจนขึ้น */
  .mobile-back-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: #e0f2fe; /* สีฟ้าอ่อนคมชัด */
    border: 1.5px solid ${PRIMARY_COLOR};
    color: ${PRIMARY_COLOR};
    cursor: pointer;
    transition: all 0.15s ease;
    flex-shrink: 0;
  }

  .mobile-back-btn:active {
    transform: scale(0.92);
    background: ${PRIMARY_COLOR};
    color: #ffffff;
  }

  .back-icon {
    font-size: 24px;
    font-weight: 700;
    line-height: 1;
  }

  .mobile-nav-title {
    display: flex;
    flex-direction: column;
  }

  .app-subtitle {
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
    margin-bottom: 2px;
  }

  .exam-title {
    font-size: 20px;
    font-weight: 700;
    color: #0f172a;
    margin: 0;
    line-height: 1.2;
    letter-spacing: -0.2px;
  }

  /* ปรับการ์ดตัวเลือก (ปุ่มสาขา/ชั้นปี) ให้เด่น ปรับตัวหนังสือให้เข้มและคม */
  .selection-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 14px;
    margin-top: 16px;
  }

  .selection-card {
    background: #ffffff;
    border: 2px solid #cbd5e1; /* เพิ่มขอบให้เห็นเขตรูปทรงปุ่มชัดเจน */
    border-radius: 16px;
    padding: 18px 20px;
    display: flex;
    align-items: center;
    gap: 16px;
    cursor: pointer;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
  }

  .selection-card:hover, .selection-card:active {
    border-color: ${PRIMARY_COLOR};
    transform: translateY(-2px);
    box-shadow: 0 10px 15px -3px rgba(2, 132, 199, 0.15), 0 4px 6px -4px rgba(2, 132, 199, 0.1);
    background: #f0f9ff;
  }

  /* กล่องไอคอนในการ์ด */
  .card-icon {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background: #e0f2fe;
    color: ${PRIMARY_COLOR};
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    flex-shrink: 0;
    border: 1px solid #bae6fd;
  }

  /* ตัวหนังสือในปุ่มการ์ด */
  .card-info h3 {
    margin: 0 0 4px 0;
    font-size: 17px;
    font-weight: 700; /* สไตล์เข้ม ตัวใหญ่ อ่านง่าย */
    color: #0f172a;
    line-height: 1.3;
  }

  .card-info span {
    font-size: 13px;
    font-weight: 500;
    color: #475569; /* ปรับสีข้อความย่อยให้เข้มขึ้น */
  }

  /* ลูกศรชี้ขวาเพิ่มมิติว่าคลิกได้ */
  .card-arrow {
    margin-left: auto;
    font-size: 20px;
    font-weight: 700;
    color: #94a3b8;
  }

  .selection-card:hover .card-arrow {
    color: ${PRIMARY_COLOR};
  }
`}</style>

      <Navbar />

      {/* Mobile App Style Header */}
      <div className="exam-header">
        <div className="exam-container">
          <div className="mobile-nav-bar">
            {/* ปุ่มย้อนกลับสไตล์แอปมือถือ (มีกรอบวงกลม กดง่าย ไม่พลาด) */}
            <button className="mobile-back-btn" onClick={handleBack} aria-label="ย้อนกลับ">
              <span className="back-icon">‹</span>
            </button>
            
            <div className="mobile-nav-title">
              <span className="app-subtitle">
                {step === 1 && "ระบบสอบกลางภาค"}
                {step === 2 && `สาขา: ${selectedBranch}`}
                {step === 3 && `${selectedBranch} / ${selectedYear}`}
              </span>
              <h1 className="exam-title">
                {step === 1 && "เลือกสาขาวิชา"}
                {step === 2 && "เลือกระดับชั้นปี"}
                {step === 3 && "รายการข้อสอบ"}
              </h1>
            </div>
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
                  <span>คลิกเพื่อดูข้อสอบกลางภาค</span>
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
                <h3 style={{ margin: "0 0 12px 0", fontSize: "15px" }}>➕ เพิ่มรายวิชาสอบกลางภาคใหม่</h3>
                <form onSubmit={handleAddSubject}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <div className="form-group">
                      <label>ชื่อรายวิชา</label>
                      <input
                        type="text"
                        placeholder="เช่น คณิตศาสตร์วิศวกรรม"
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
                  <p style={{ margin: 0, fontWeight: 500 }}>ยังไม่มีรายการข้อสอบกลางภาคในระดับชั้นนี้</p>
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