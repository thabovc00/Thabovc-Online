/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";
import { getExamStatus, useServerNow, EXAM_STATUS_STYLE } from "./examStatus";
import Pagination from "./components/Pagination";

const majorTranslations = {
  "automotive": "ช่างยนต์",
  "electrical": "ช่างไฟฟ้า",
  "electronics": "ช่างอิเล็กทรอนิกส์",
  "digital-business": "เทคโนโลยีธุรกิจดิจิทัล",
  "hospital-business": "ธุรกิจสถานพยาบาล",
  "tourism": "การท่องเที่ยว",
  "hotel": "การโรงแรม",
  "marketing": "การตลาด",
  "accounting": "การบัญชี",
  "food-nutrition": "อาหารและโภชนาการ",
  "architecture": "สถาปัตยกรรม"
};

// กันอักขระพิเศษในชื่อวิชา ก่อนนำไปแสดงใน HTML ของหน้าต่างแจ้งเตือน
const escapeHtml = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// สาขาของนักเรียน → ชื่อสาขาที่ใช้ในตาราง exam_midterm / exam_final (ตรงกับหน้า ExamMidterm / ExamFinal)
const EXAM_BRANCH_BY_MAJOR = {
  "automotive": "ช่างยนต์",
  "electrical": "ช่างไฟฟ้ากำลัง",
  "hospital-business": "การจัดการธุรกิจสถานพยาบาล",
  "accounting": "การบัญชี",
  "digital-business": "เทคโนโลยีธุรกิจดิจิทัล",
  // กรณีเก็บสาขาเป็นชื่อไทยแบบย่อ
  "ช่างไฟฟ้า": "ช่างไฟฟ้ากำลัง",
  "ธุรกิจสถานพยาบาล": "การจัดการธุรกิจสถานพยาบาล",
};

// รวมชื่อสาขาที่เป็นไปได้ทั้งหมดไว้ค้นหา (ชื่อในตารางข้อสอบ, ชื่อไทย, ค่าดิบ)
const examBranchCandidates = (rawMajor) => {
  const thai = majorTranslations[rawMajor] || rawMajor;
  return [...new Set([EXAM_BRANCH_BY_MAJOR[rawMajor], EXAM_BRANCH_BY_MAJOR[thai], thai, rawMajor].filter(Boolean))];
};

// ช่องการสอบ 2 ช่อง: กลางภาค / ปลายภาค (คนละตารางในฐานข้อมูล)
const EXAM_TYPES = [
  { key: "midterm", table: "exam_midterm", label: "สอบกลางภาค", icon: "📝", color: "#0284c7", bg: "#f0f9ff", border: "#bae6fd" },
  { key: "final",   table: "exam_final",   label: "สอบปลายภาค", icon: "🎓", color: "#E99A16", bg: "#fffbeb", border: "#fde68a" },
];

// จำนวนวิชาต่อหน้าในรายการวิชาเรียน
const PAGE_SIZE = 8;

// คอลัมน์ตารางวิชา (หัวตารางและแถวใช้ค่าเดียวกัน จะได้ตรงกันเสมอ)
const COURSE_GRID = "32px minmax(0,2fr) 110px minmax(0,1.4fr) 250px";

export default function ProfilePage() {
  const navigate = useNavigate();
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const now = useServerNow(); // เวลาที่ซิงก์กับเซิร์ฟเวอร์ ใช้ตัดสินว่าข้อสอบเปิดอยู่หรือไม่

  const [studentInfo, setStudentInfo] = useState({
    name: "", major: "", level: "", initial: "S", username: "", rawMajor: ""
  });
  const [myCourses, setMyCourses]             = useState([]);
  const [isDeleting, setIsDeleting]           = useState(null);
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [isDeletingAll, setIsDeletingAll]     = useState(false);
  const [loadingCourses, setLoadingCourses]   = useState(true);
  const [loadError, setLoadError]             = useState("");
  const [exams, setExams]                     = useState({ midterm: [], final: [] });
  const [loadingExams, setLoadingExams]       = useState(true);
  const [examError, setExamError]             = useState("");
  const [isMobile, setIsMobile]               = useState(window.innerWidth <= 992);
  const [activeTab, setActiveTab]               = useState("courses"); // courses | exams
  const [page, setPage]                       = useState(1);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 992);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/"); return; }
    const firstName = localStorage.getItem("userFirstName") || "";
    const lastName  = localStorage.getItem("userLastName")  || "";
    const major     = localStorage.getItem("userMajor")     || "";
    const level     = localStorage.getItem("userLevel")     || ""; // เช่น ปวช.1, ปวช.2, ปวช.3
    const username  = localStorage.getItem("userName")      || "";
    
    setStudentInfo({
      name:    firstName ? `${firstName} ${lastName}` : "นักศึกษา เทคโนโลยีวิชาชีพท่าบ่อ",
      major:   majorTranslations[major] || major || "ทั่วไป",
      rawMajor: major, // เก็บค่าดิบไว้ใช้แปลเป็นภาษาไทยในชื่อไฟล์
      level, 
      initial: firstName ? firstName.charAt(0) : "S", 
      username
    });
    
    // ดึงรหัสวิชาที่ลงทะเบียนจาก enrollments แล้วไปเอารายละเอียดจากตาราง courses (ฐานข้อมูลหลัก)
    const fetchMyCourses = async () => {
      if (!username) { setLoadingCourses(false); return; }
      try {
        setLoadingCourses(true);
        const { data: enrolled, error } = await supabase
          .from("enrollments")
          .select("course_id")
          .eq("username", username);
        if (error) throw error;

        const ids = (enrolled || []).map((d) => d.course_id);
        localStorage.setItem("registeredCourses", JSON.stringify(ids));

        if (ids.length === 0) {
          setMyCourses([]);
          setLoadError("");
          return;
        }

        const { data: rows, error: courseErr } = await supabase
          .from("courses")
          .select("id, subject, subject_code, teacher, color")
          .in("id", ids);
        if (courseErr) throw courseErr;

        // เรียงตามลำดับที่ลงทะเบียน และข้ามวิชาที่ถูกลบออกจากระบบแล้ว
        const byId = new Map((rows || []).map((c) => [c.id, c]));
        setMyCourses(ids.map((id) => byId.get(id)).filter(Boolean));
        setLoadError("");
      } catch (err) {
        console.error("Error fetching my courses:", err.message);
        setLoadError("โหลดรายวิชาไม่สำเร็จ กรุณารีเฟรชหน้านี้อีกครั้ง");
      } finally {
        setLoadingCourses(false);
      }
    };

    // ดึงข้อสอบกลางภาค/ปลายภาค ของสาขา + ชั้นปีของนักเรียน (ทั้งสองตารางพร้อมกัน)
    const fetchExams = async (silent = false) => {
      const branches = examBranchCandidates(major);
      if (!level || branches.length === 0) { setLoadingExams(false); return; }
      try {
        if (!silent) setLoadingExams(true);
        const results = await Promise.all(
          EXAM_TYPES.map((t) =>
            supabase
              .from(t.table)
              .select("id, subject_name, link, is_enabled, opens_at, closes_at")
              .in("branch", branches)
              .eq("year", level)
              .order("id", { ascending: true })
          )
        );
        const next = {};
        results.forEach((res, i) => {
          if (res.error) throw res.error;
          next[EXAM_TYPES[i].key] = res.data || [];
        });
        setExams(next);
        setExamError("");
      } catch (err) {
        console.error("Error fetching exams:", err.message);
        if (!silent) setExamError("โหลดรายการข้อสอบไม่สำเร็จ กรุณารีเฟรชหน้านี้อีกครั้ง");
      } finally {
        if (!silent) setLoadingExams(false);
      }
    };

    fetchMyCourses();
    fetchExams();

    // รีเฟรชข้อสอบเงียบ ๆ ทุก 60 วินาที เพื่อให้การเปิด/ปิดสอบของครูมีผลกับหน้าที่เปิดค้างไว้
    const examTimer = setInterval(() => fetchExams(true), 60000);
    return () => clearInterval(examTimer);
  }, [isLoggedIn]);

  // 📅 ดูตารางเรียนของฉัน: ดึงรูปจากตาราง class_schedules (อัปโหลดผ่านหน้า ScheduleManager)
  // ลำดับการค้นหา: สาขาของนักเรียน → "all" (ทุกสาขาในชั้นนั้น) → รูปเดิมในโฟลเดอร์ /images (ใช้สำรอง)
 // 📅 ดูตารางเรียนของฉัน: ดึงรูปจากตาราง class_schedules
const handleViewSchedule = async () => {
  const currentLevel = studentInfo.level || "ปวช.1";
  
  // แปลงชื่อภาษาไทยกลับเป็นคีย์อังกฤษเพื่อเทียบกับฐานข้อมูลโดยเฉพาะ
  const thaiToKeyMap = {
    "ช่างยนต์": "automotive",
    "ช่างไฟฟ้า": "electrical",
    "ช่างอิเล็กทรอนิกส์": "electronics",
    "เทคโนโลยีธุรกิจดิจิทัล": "digital-business",
    "ธุรกิจสถานพยาบาล": "hospital-business",
    "การท่องเที่ยว": "tourism",
    "การโรงแรม": "hotel",
    "การตลาด": "marketing",
    "การบัญชี": "accounting",
    "อาหารและโภชนาการ": "food-nutrition",
    "สถาปัตยกรรม": "architecture"
  };

  const currentMajorTh = studentInfo.major || "ช่างยนต์";
  const mappedKey = thaiToKeyMap[currentMajorTh] || studentInfo.rawMajor || "automotive";

  // รวมคำค้นหาทั้งคีย์อังกฤษที่แมปแล้ว, ค่าดิบ, ชื่อไทย และ all
  const majorCandidates = [
    mappedKey,
    studentInfo.rawMajor,
    currentMajorTh,
    "all"
  ].filter(Boolean);

  Swal.fire({ title: "กำลังโหลดตารางเรียน...", allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const { data, error } = await supabase
      .from("class_schedules")
      .select("image_url, major, updated_at")
      .eq("level", currentLevel)
      .in("major", majorCandidates);

    if (error) throw error;

    const list = data || [];
    const row =
      list.find((r) => r.major === mappedKey) ||
      list.find((r) => r.major === studentInfo.rawMajor) ||
      list.find((r) => r.major === currentMajorTh) ||
      list.find((r) => r.major === "all");

    if (row?.image_url) {
      Swal.fire({
        title: `📅 ตารางเรียนชั้น ${currentLevel}`,
        text: `สาขาวิชา${currentMajorTh}`,
        imageUrl: row.image_url,
        imageAlt: `ตารางเรียน ${currentLevel}`,
        imageWidth: 550,
        imageHeight: 380,
        customClass: {
          image: 'object-contain rounded-lg border border-slate-200'
        },
        footer: row.updated_at
          ? `อัปเดตล่าสุด ${new Date(row.updated_at).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" })}`
          : undefined,
        showCancelButton: true,
        confirmButtonColor: "#64748b",
        cancelButtonColor: "#2563eb",
        confirmButtonText: "❌ ปิดหน้าต่าง",
        cancelButtonText: "🔗 เปิดรูปภาพขนาดเต็ม",
        allowOutsideClick: true,
        allowEscapeKey: true
      }).then((result) => {
        if (result.dismiss === Swal.DismissReason.cancel) {
          window.open(row.image_url, '_blank');
        }
      });
    } else {
      Swal.fire({
        icon: "info",
        title: "ยังไม่มีตารางเรียนในระบบ",
        text: `ชั้น ${currentLevel} สาขา${currentMajorTh} ยังไม่ได้อัปโหลดตารางเรียนในฐานข้อมูล`,
        confirmButtonText: "ตกลง"
      });
    }
  } catch (err) {
    console.error("Error fetching schedule:", err.message);
    Swal.fire({
      icon: "error",
      title: "เกิดข้อผิดพลาด",
      text: `ไม่สามารถโหลดตารางเรียนได้: ${err.message}`,
      confirmButtonText: "ตกลง"
    });
  }
};

  const handleUnenroll = (course) => {
    Swal.fire({
      icon: "warning", title: "ยืนยันการลบวิชา?",
      html: `ต้องการลบ <b>${escapeHtml(course.subject)}</b> ออกจากการลงทะเบียนใช่หรือไม่?`,
      showCancelButton: true, confirmButtonColor: "#ef4444", cancelButtonColor: "#64748b",
      confirmButtonText: "ยืนยันลบ", cancelButtonText: "ยกเลิก"
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      setIsDeleting(course.id);
      try {
        const { error } = await supabase.from("enrollments").delete()
          .eq("username", studentInfo.username).eq("course_id", course.id);
        if (error) throw error;
        const updated = myCourses.filter(c => c.id !== course.id);
        setMyCourses(updated);
        setSelectedCourses(prev => prev.filter(id => id !== course.id));
        localStorage.setItem("registeredCourses", JSON.stringify(updated.map(c => c.id)));
        Swal.fire({ icon: "success", title: "ลบวิชาสำเร็จ", timer: 1500, showConfirmButton: false });
      } catch (err) {
        Swal.fire("ขัดข้อง", err.message, "error");
      } finally { setIsDeleting(null); }
    });
  };

  const handleUnenrollSelected = () => {
    if (!selectedCourses.length) return;
    const names = myCourses.filter(c => selectedCourses.includes(c.id)).map(c => `• ${escapeHtml(c.subject)}`).join("<br>");
    Swal.fire({
      icon: "warning", title: `ยืนยันการลบ ${selectedCourses.length} วิชา?`,
      html: `<div style="text-align:left;background:#fef2f2;padding:10px 14px;border-radius:8px;font-size:13px;color:#991b1b;line-height:1.8">${names}</div>`,
      showCancelButton: true, confirmButtonColor: "#ef4444", cancelButtonColor: "#64748b",
      confirmButtonText: "ยืนยันลบทั้งหมด", cancelButtonText: "ยกเลิก"
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      setIsDeletingAll(true);
      try {
        const { error } = await supabase.from("enrollments").delete()
          .eq("username", studentInfo.username).in("course_id", selectedCourses);
        if (error) throw error;
        const updated = myCourses.filter(c => !selectedCourses.includes(c.id));
        setMyCourses(updated); setSelectedCourses([]);
        localStorage.setItem("registeredCourses", JSON.stringify(updated.map(c => c.id)));
        Swal.fire({ icon: "success", title: "ลบวิชาสำเร็จ", timer: 1500, showConfirmButton: false });
      } catch (err) {
        Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
      } finally { setIsDeletingAll(false); }
    });
  };

  const toggleSelectAll = () => {
    setSelectedCourses(selectedCourses.length === myCourses.length ? [] : myCourses.map(c => c.id));
  };

  // ── ตัวเลขสรุปบนแดชบอร์ด ──
  const allExams = [...exams.midterm, ...exams.final];
  const examCounts = allExams.reduce((c, e) => {
    const state = getExamStatus(e, now).state;
    c[state] = (c[state] || 0) + 1;
    return c;
  }, {});
  const openExamCount = examCounts.open || 0;
  const upcomingExamCount = examCounts.upcoming || 0;

  // แบ่งหน้ารายวิชา: ถ้าลบวิชาจนหน้าปัจจุบันว่าง จะถอยไปหน้าสุดท้ายเอง
  const pageCount = Math.max(1, Math.ceil(myCourses.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pagedCourses = myCourses.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const tabs = [
    { key: "courses", label: "วิชาเรียนของฉัน", count: myCourses.length, loading: loadingCourses, color: "#2563eb" },
    { key: "exams", label: "การสอบ", count: allExams.length, loading: loadingExams, color: "#d97706" },
  ];

  const statCards = [
    { label: "วิชาที่ลงทะเบียน", icon: "📚", value: myCourses.length, loading: loadingCourses, color: "#2563eb", bg: "#eff6ff", tab: "courses" },
    { label: "ข้อสอบที่เปิดอยู่", icon: "🟢", value: openExamCount, loading: loadingExams, color: "#047857", bg: "#ecfdf5", tab: "exams" },
    { label: "กำลังจะเปิดสอบ", icon: "🟡", value: upcomingExamCount, loading: loadingExams, color: "#b45309", bg: "#fffbeb", tab: "exams" },
    { label: "ข้อสอบทั้งหมด", icon: "📝", value: allExams.length, loading: loadingExams, color: "#475569", bg: "#f1f5f9", tab: "exams" },
  ];

  // ── Mobile card ──
  const renderMobileCard = (course, idx) => {
    const selected = selectedCourses.includes(course.id);
    return (
      <div key={course.id} style={{
        display: "flex", alignItems: "flex-start", gap: 12,
        padding: "14px 16px",
        background: selected ? "#fef2f2" : idx % 2 === 0 ? "#fff" : "#fafafa",
        borderBottom: "1px solid #f1f5f9"
      }}>
        <input type="checkbox" checked={selected}
          onChange={(e) => setSelectedCourses(prev => e.target.checked ? [...prev, course.id] : prev.filter(id => id !== course.id))}
          style={{ width: 16, height: 16, marginTop: 3, cursor: "pointer", accentColor: "#ef4444", flexShrink: 0 }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span style={{ width: 4, height: 40, borderRadius: 4, background: course.color || "#2563eb", flexShrink: 0 }} />
            <span style={{ fontSize: 15, fontWeight: 700, color: "#1e293b", lineHeight: 1.4 }}>
              {course.subject}
            </span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingLeft: 12 }}>
            <span style={{ background: "#f1f5f9", color: "#64748b", padding: "2px 8px", borderRadius: 4, fontSize: 12, fontWeight: 600 }}>
              {course.subject_code || course.id}
            </span>
            <span style={{ color: course.color || "#2563eb", fontSize: 12, fontWeight: 600 }}>
              {course.teacher}
            </span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            <button onClick={() => navigate(`/course/${course.id}`)} style={{
              flex: "1 1 40%", padding: "11px 14px", borderRadius: 10, border: "none",
              background: "#2563eb", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer"
            }}>เข้าเรียน</button>
            <button onClick={() => window.open(`/check-in/${encodeURIComponent(course.id)}`, "_blank")} style={{
              flex: "1 1 40%", padding: "11px 14px", borderRadius: 10, border: "none",
              background: "#16a34a", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer"
            }}>✅ เช็คชื่อ</button>
            <button disabled={isDeleting === course.id} onClick={() => handleUnenroll(course)} style={{
              padding: "11px 14px", borderRadius: 10, border: "1px solid #fecaca",
              background: "#fff5f5", color: "#ef4444", fontSize: 13, fontWeight: 600,
              cursor: isDeleting === course.id ? "not-allowed" : "pointer",
              opacity: isDeleting === course.id ? 0.5 : 1
            }}>
              {isDeleting === course.id ? "กำลังลบ..." : "ลบ"}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ── Desktop row ──
  const renderDesktopRow = (course, idx) => {
    const selected = selectedCourses.includes(course.id);
    return (
      <div key={course.id} style={{
        display: "grid", gridTemplateColumns: COURSE_GRID,
        gap: 12, alignItems: "center", padding: "14px 16px",
        background: selected ? "#fef2f2" : idx % 2 === 0 ? "#fff" : "#fafafa",
        borderBottom: "1px solid #f1f5f9", transition: "background 0.15s"
      }}>
        <input type="checkbox" checked={selected}
          onChange={(e) => setSelectedCourses(prev => e.target.checked ? [...prev, course.id] : prev.filter(id => id !== course.id))}
          style={{ width: 16, height: 16, cursor: "pointer", accentColor: "#ef4444" }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span style={{ width: 4, minHeight: 20, borderRadius: 4, background: course.color || "#2563eb", alignSelf: "stretch", flexShrink: 0 }} />
          <span title={course.subject} style={{ fontSize: 13, fontWeight: 600, color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {course.subject}
          </span>
        </div>
        <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600, whiteSpace: "nowrap" }}>{course.subject_code || course.id}</span>
        <span title={course.teacher} style={{ fontSize: 13, color: course.color || "#2563eb", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {course.teacher}
        </span>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={() => window.open(`/check-in/${encodeURIComponent(course.id)}`, "_blank")} style={{
            padding: "5px 12px", borderRadius: 8, border: "none",
            background: "#16a34a", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap"
          }}>✅ เช็คชื่อ</button>
          <button onClick={() => navigate(`/course/${course.id}`)} style={{
            padding: "5px 12px", borderRadius: 8, border: "1px solid #bfdbfe",
            background: "#eff6ff", color: "#2563eb", fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap"
          }}>เข้าเรียน</button>
          <button disabled={isDeleting === course.id} onClick={() => handleUnenroll(course)} style={{
            padding: "5px 12px", borderRadius: 8, border: "1px solid #fecaca",
            background: "#fff5f5", color: "#ef4444", fontSize: 12, fontWeight: 600,
            cursor: isDeleting === course.id ? "not-allowed" : "pointer",
            opacity: isDeleting === course.id ? 0.5 : 1, whiteSpace: "nowrap"
          }}>
            {isDeleting === course.id ? "กำลังลบ..." : "ลบ"}
          </button>
        </div>
      </div>
    );
  };

  // ── ช่องการสอบ (กลางภาค / ปลายภาค) ──
  const renderExamCard = (t) => {
    const items = exams[t.key] || [];
    const note = { textAlign: "center", padding: "24px 16px", fontSize: 13 };
    return (
      <div key={t.key} style={{ background: "#fff", borderRadius: 16, border: `1px solid ${t.border}`, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", background: t.bg, borderBottom: `1px solid ${t.border}` }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: t.color }}>{t.icon} {t.label}</span>
          {!loadingExams && !examError && (
            <span style={{ fontSize: 11, fontWeight: 700, color: t.color, background: "#fff", border: `1px solid ${t.border}`, padding: "2px 10px", borderRadius: 100 }}>
              {items.length} วิชา
            </span>
          )}
        </div>

        <div style={{ maxHeight: 420, overflowY: "auto" }}>
          {loadingExams ? (
            <p style={{ ...note, color: "#64748b", margin: 0 }}>กำลังโหลดรายการข้อสอบ...</p>
          ) : examError ? (
            <p style={{ ...note, color: "#b91c1c", margin: 0 }}>{examError}</p>
          ) : items.length === 0 ? (
            <p style={{ ...note, color: "#94a3b8", margin: 0 }}>ยังไม่มีรายการ{t.label}</p>
          ) : (
            items.map((item, idx) => {
              // เปิดเฉพาะลิงก์ http/https เพื่อความปลอดภัย
              const href = /^https?:\/\//i.test(item.link || "") ? item.link : null;
              const status = getExamStatus(item, now);
              const st = EXAM_STATUS_STYLE[status.state];
              return (
                <div key={item.id} style={{
                  display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10,
                  padding: "12px 16px", background: idx % 2 === 0 ? "#fff" : "#fafafa",
                  borderBottom: idx === items.length - 1 ? "none" : "1px solid #f1f5f9"
                }}>
                  <div style={{ minWidth: 0, flex: "1 1 180px" }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#1e293b", lineHeight: 1.45, overflowWrap: "anywhere" }}>
                      {item.subject_name}
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: st.color, marginTop: 2, lineHeight: 1.5 }}>
                      {st.icon} {status.label} • {status.detail}
                    </div>
                  </div>

                  {status.state === "open" ? (
                    href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" style={{
                        flexShrink: 0, padding: "6px 14px", borderRadius: 8, background: t.color, color: "#fff",
                        fontSize: 12, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap"
                      }}>
                        เข้าสอบ ↗
                      </a>
                    ) : (
                      <span style={{ flexShrink: 0, fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap" }}>ลิงก์ไม่ถูกต้อง</span>
                    )
                  ) : (
                    <span aria-disabled="true" style={{
                      flexShrink: 0, padding: "6px 14px", borderRadius: 8, background: "#e2e8f0", color: "#94a3b8",
                      fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", cursor: "not-allowed"
                    }}>
                      {status.state === "upcoming" ? "ยังไม่เปิดสอบ" : "ปิดการสอบ"}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <Navbar />
      <div style={{
        display: "flex", gap: 28, width: "100%", maxWidth: "none", margin: 0,
        boxSizing: "border-box",
        padding: isMobile ? "16px" : "36px 40px",
        flexDirection: isMobile ? "column" : "row",
        alignItems: "flex-start"
      }}>
        {/* ── Sidebar ── */}
        {isMobile ? (
          <aside style={{
            width: "100%", boxSizing: "border-box", background: "#fff", borderRadius: 16,
            border: "1px solid #e2e8f0", padding: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.04)"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{
                width: 52, height: 52, borderRadius: "50%", flexShrink: 0,
                background: "linear-gradient(135deg,#2563eb,#7c3aed)", color: "#fff",
                fontSize: 22, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center"
              }}>{studentInfo.initial}</div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700, color: "#1e293b", margin: "0 0 4px", overflowWrap: "anywhere" }}>{studentInfo.name}</h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <span style={{ background: "#eff6ff", color: "#2563eb", fontSize: 11, fontWeight: 700, padding: "2px 9px", borderRadius: 100 }}>
                    {studentInfo.level || "ไม่ระบุชั้น"}
                  </span>
                  <span style={{ background: "#f1f5f9", color: "#475569", fontSize: 11, fontWeight: 600, padding: "2px 9px", borderRadius: 100 }}>
                    {studentInfo.major}
                  </span>
                </div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
              <button onClick={handleViewSchedule} style={{
                padding: "11px 8px", background: "#0f172a", color: "#fff", border: "none",
                borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: "pointer"
              }}>📅 ตารางเรียน</button>
              <button onClick={() => window.open("/login-history", "_blank")} style={{
                padding: "11px 8px", background: "#fff", color: "#334155", border: "1px solid #cbd5e1",
                borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: "pointer"
              }}>🕘 ประวัติใช้งาน</button>
            </div>
          </aside>
        ) : (
        <aside style={{
          width: isMobile ? "100%" : 280, flexShrink: 0, background: "#fff", borderRadius: 20,
          border: "1px solid #e2e8f0", padding: "28px 20px", textAlign: "center",
          boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
          position: isMobile ? "static" : "sticky", top: 88
        }}>
          <div style={{
            width: 80, height: 80, borderRadius: "50%",
            background: "linear-gradient(135deg,#2563eb,#7c3aed)",
            color: "#fff", fontSize: 32, fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px"
          }}>{studentInfo.initial}</div>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", marginBottom: 4 }}>{studentInfo.name}</h2>
          <span style={{ display: "inline-block", background: "#eff6ff", color: "#2563eb", fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 100, marginBottom: 20 }}>
            🎓 นักศึกษาในระบบ
          </span>
          <hr style={{ border: "none", borderTop: "1px solid #f1f5f9", margin: "0 0 18px" }} />
          <div style={{ textAlign: "left", marginBottom: 14, background: "#f8fafc", padding: 12, borderRadius: 12, border: "1px solid #f1f5f9" }}>
          {[
            { label: "ระดับชั้น", value: studentInfo.level || "ไม่ระบุ" },
            { label: "สาขาวิชา", value: studentInfo.major },
            { label: "วิชาที่ลงทะเบียน", value: `${myCourses.length} วิชา` }
          ].map((item, i, arr) => (
            <div key={item.label} style={{ textAlign: "left", marginBottom: i === arr.length - 1 ? 0 : 12 }}>
              <p style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, margin: "0 0 2px", textTransform: "uppercase", letterSpacing: "0.5px" }}>{item.label}</p>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#334155", margin: 0 }}>{item.value}</p>
            </div>
          ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 13, color: "#10b981", fontWeight: 600, marginBottom: 20 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981" }} />
            ออนไลน์กำลังใช้งาน
          </div>

          {/* 📅 ปุ่มกดดูตารางเรียนแบบ Dynamic เพิ่มใหม่ตามบรีฟ */}
          <button 
            onClick={handleViewSchedule}
            style={{
              width: "100%",
              padding: "11px 16px",
              background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
              color: "#fff",
              border: "none",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: "700",
              cursor: "pointer",
              boxShadow: "0 4px 12px rgba(15, 23, 42, 0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              transition: "transform 0.1s"
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = "scale(1.02)"}
            onMouseLeave={(e) => e.currentTarget.style.transform = "scale(1)"}
          >
            📅 ดูตารางเรียนของฉัน
          </button>
          <button
 onClick={() => window.open("/login-history", "_blank")}
  style={{
    width: "100%", marginTop: 10, padding: "11px 16px",
    background: "#fff", color: "#334155",
    border: "1px solid #cbd5e1", borderRadius: 12,
    fontSize: 13, fontWeight: 700, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", gap: 8
  }}
>
  🕘 ประวัติการใช้งาน
</button>
        </aside>
        )}

        {/* ── Main ── */}
        <main style={{ flex: 1, minWidth: 0, width: "100%" }}>
          <div style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1e293b", margin: "0 0 4px" }}>แดชบอร์ดการเรียน</h1>
            <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>ภาพรวมวิชาที่ลงทะเบียนและการสอบของคุณ</p>
          </div>

          {/* ── การ์ดสรุป ── */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(auto-fit, minmax(150px, 1fr))", gap: isMobile ? 10 : 12, marginBottom: 16 }}>
            {statCards.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => { setActiveTab(c.tab); setPage(1); }}
                style={{
                  textAlign: "left", cursor: "pointer", padding: isMobile ? "10px 12px" : "14px 16px", borderRadius: 14,
                  background: "#fff", border: "1px solid #e2e8f0",
                  display: "flex", alignItems: "center", gap: isMobile ? 10 : 12,
                  boxShadow: "0 2px 12px rgba(0,0,0,0.03)"
                }}
              >
                <span style={{ width: 40, height: 40, borderRadius: 10, background: c.bg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0 }}>
                  {c.icon}
                </span>
                <span>
                  <span style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#94a3b8" }}>{c.label}</span>
                  <span style={{ display: "block", fontSize: 22, fontWeight: 700, color: c.color, lineHeight: 1.3 }}>
                    {c.loading ? "…" : c.value}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {/* ── แท็บ ── */}
          <div role="tablist" style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
            {tabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => { setActiveTab(t.key); setPage(1); }}
                  style={{
                    flex: isMobile ? "1 1 0" : "0 0 auto",
                    padding: isMobile ? "11px 10px" : "10px 18px", borderRadius: 12, fontSize: isMobile ? 13 : 14, fontWeight: 700, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    border: `1.5px solid ${active ? t.color : "#e2e8f0"}`,
                    background: active ? t.color : "#fff",
                    color: active ? "#fff" : "#475569",
                    transition: "all 0.15s"
                  }}
                >
                  {t.label}
                  <span style={{
                    minWidth: 22, padding: "0 7px", borderRadius: 999, fontSize: 12, lineHeight: "20px",
                    background: active ? "rgba(255,255,255,0.25)" : "#f1f5f9",
                    color: active ? "#fff" : "#64748b"
                  }}>
                    {t.loading ? "…" : t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeTab === "courses" && (
          <>
          {loadingCourses ? (
            <p style={{ textAlign: "center", padding: "40px 0", color: "#64748b", fontSize: 14, background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0" }}>
              กำลังโหลดรายวิชาของคุณ...
            </p>
          ) : loadError ? (
            <p style={{ textAlign: "center", padding: "40px 20px", color: "#b91c1c", fontSize: 14, background: "#fef2f2", borderRadius: 16, border: "1px solid #fecaca" }}>
              {loadError}
            </p>
          ) : myCourses.length === 0 ? (
            <div style={{ background: "#fff", borderRadius: 16, border: "1px dashed #cbd5e1", padding: "60px 20px", textAlign: "center" }}>
              <span style={{ fontSize: 44, display: "block", marginBottom: 14 }}>📚</span>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#475569", marginBottom: 8 }}>ยังไม่มีวิชาที่ลงทะเบียน</h3>
              <p style={{ fontSize: 13, color: "#94a3b8", marginBottom: 18 }}>เข้าไปเลือกวิชาที่ต้องการเรียนได้เลยครับ</p>
              <button onClick={() => navigate("/courses")} style={{ background: "#2563eb", color: "#fff", border: "none", padding: "9px 22px", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                🔍 ไปเลือกวิชาเรียน
              </button>
            </div>
          ) : (
            <div style={{ background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0", overflow: "hidden" }}>

              {/* Header */}
              <div style={{ padding: "12px 16px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>

                {/* ปุ่มลบที่เลือก */}
                {selectedCourses.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13, color: "#ef4444", fontWeight: 600 }}>เลือกแล้ว {selectedCourses.length} วิชา</span>
                    <button onClick={handleUnenrollSelected} disabled={isDeletingAll} style={{
                      padding: "5px 14px", borderRadius: 8, border: "none",
                      background: "#ef4444", color: "#fff", fontSize: 12, fontWeight: 700,
                      cursor: isDeletingAll ? "not-allowed" : "pointer", opacity: isDeletingAll ? 0.5 : 1
                    }}>
                      {isDeletingAll ? "กำลังลบ..." : `🗑️ ลบที่เลือก (${selectedCourses.length})`}
                    </button>
                    <button onClick={() => setSelectedCourses([])} style={{
                      padding: "5px 12px", borderRadius: 8, border: "1px solid #cbd5e1",
                      background: "#fff", color: "#64748b", fontSize: 12, fontWeight: 600, cursor: "pointer"
                    }}>ยกเลิกการเลือก</button>
                  </div>
                )}

                {/* เลือกทั้งหมด */}
                <div style={isMobile
                  ? { display: "flex", alignItems: "center", gap: 8 }
                  : { display: "grid", gridTemplateColumns: COURSE_GRID, gap: 12, alignItems: "center" }}>
                  <input type="checkbox"
                    checked={selectedCourses.length === myCourses.length && myCourses.length > 0}
                    onChange={toggleSelectAll}
                    style={{ width: 16, height: 16, cursor: "pointer", accentColor: "#ef4444" }}
                  />
                  <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>
                    {isMobile ? "เลือกทั้งหมด" : "เลือกทั้งหมด / ชื่อวิชา"}
                  </span>
                  {!isMobile && (
                    <>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>รหัสวิชา</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>ผู้สอน</span>
                      <span />
                    </>
                  )}
                </div>
              </div>

              {/* รายการวิชา */}
              {pagedCourses.map((course, idx) =>
                isMobile ? renderMobileCard(course, idx) : renderDesktopRow(course, idx)
              )}

            </div>
          )}
          {!loadingCourses && !loadError && myCourses.length > 0 && (
            <Pagination page={safePage} total={myCourses.length} pageSize={PAGE_SIZE} onChange={setPage} accent="#2563eb" compact={isMobile} />
          )}
          </>
          )}

          {/* ── ช่องการสอบ ── */}
          {activeTab === "exams" && (
          <div>
            <div style={{ marginBottom: 14 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: "#1e293b", margin: "0 0 4px" }}>การสอบของฉัน</h2>
              <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
                {studentInfo.level && studentInfo.major
                  ? `ข้อสอบของ ${studentInfo.level} สาขา${studentInfo.major}`
                  : "ยังไม่ได้ระบุชั้นปีหรือสาขาวิชาในบัญชีของคุณ"}
              </p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
              {EXAM_TYPES.map(renderExamCard)}
            </div>
          </div>
          )}

        </main>
      </div>
    </>
  );
}