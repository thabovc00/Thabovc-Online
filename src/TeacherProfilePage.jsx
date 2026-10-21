/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";
import {
  openEditCourseDialog,
  esc,
  categoryOptions,
  levelOptions,
  LABEL_STYLE,
  INPUT_STYLE,
  imageFieldHtml,
  descriptionFieldsHtml,
  readDescriptionFields,
  setupCourseDialog,
  FALLBACK_IMAGE,
} from "./courseEditDialog";

// ── ตั้งค่าการอัปโหลดตารางเรียน ──
const SCHEDULE_BUCKET = "schedules";
const SCHEDULE_MAX_MB = 5;
const SCHEDULE_TYPES = ["image/png", "image/jpeg", "image/webp"];

// key ใช้ตั้งชื่อโฟลเดอร์ใน Storage (ภาษาอังกฤษเท่านั้น)
const SCHEDULE_LEVELS = [
  { id: "ปวช.1", key: "vc1" },
  { id: "ปวช.2", key: "vc2" },
  { id: "ปวช.3", key: "vc3" },
  { id: "ปวส.1", key: "hvc1" },
  { id: "ปวส.2", key: "hvc2" },
];

// ค่า = userMajor ของนักเรียน (ชุดเดียวกับ ProfilePage)
const SCHEDULE_MAJORS = {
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



// ── สไตล์ปุ่ม/ป้ายสำหรับรายการวิชา ──
const btnStyle = (bg, color, border) => ({
  padding: "6px 11px", borderRadius: 8, border: `1px solid ${border}`, background: bg,
  color, fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
});
const chipStyle = (bg, color) => ({
  fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: bg, color,
});

// SQL ที่ต้องรันครั้งเดียว เพื่อให้ระบบจำได้ว่าใครเป็นผู้เพิ่มวิชา
const CREATED_BY_SQL = "alter table public.courses add column if not exists created_by text;";

export default function TeacherProfilePage() {
  const navigate = useNavigate();
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";

  const [teacherInfo, setTeacherInfo] = useState({
    name: "คุณครู เทคโนโลยีวิชาชีพท่าบ่อ", 
    initial: "T", 
    username: "",
    major: "ช่างยนต์",
    avatarUrl: ""
  });
  const [teachingCourses, setTeachingCourses] = useState([]); // วิชาที่ฉันสอน (ตาราง course_teachers)
  const [createdCourses, setCreatedCourses] = useState([]);   // วิชาที่ฉันเพิ่ม (courses.created_by)
  const [createdSupported, setCreatedSupported] = useState(true); // false = ฐานข้อมูลยังไม่มีคอลัมน์ created_by
  const [activeTab, setActiveTab] = useState("teaching");
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 992);
  const [loading, setLoading] = useState(true);

  // ตรวจสอบขนาดหน้าจอสำหรับการแสดงผลแบบ Mobile
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 992);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ฟังก์ชันลบข้อมูลเซสชันเพื่อออกจากระบบ
  const handleLogout = async () => {
    const result = await Swal.fire({
      title: "ออกจากระบบ?",
      text: "คุณต้องการออกจากระบบการทำงานใช่หรือไม่?",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, ออกจากระบบ",
      cancelButtonText: "ยกเลิก",
    });

    if (result.isConfirmed) {
      localStorage.clear();
      await Swal.fire({
        title: "ออกจากระบบสำเร็จ",
        icon: "success",
        timer: 1200,
        showConfirmButton: false
      });
      navigate("/");
    }
  };

  // ฟังก์ชันแสดงป๊อปอัปดูรูปโปรไฟล์ขนาดใหญ่
  const handlePreviewAvatar = () => {
    if (!teacherInfo.avatarUrl) return;

    Swal.fire({
      imageUrl: teacherInfo.avatarUrl,
      imageAlt: "Teacher Profile Large",
      showConfirmButton: false,
      showCloseButton: true,
      background: "rgba(255, 255, 255, 0.95)",
      backdrop: `rgba(0,0,0,0.8)`,
      customClass: {
        image: "rounded-profile-preview"
      }
    });
  };

  // ดึงรายวิชา 2 กลุ่ม: "วิชาที่ฉันสอน" (course_teachers) และ "วิชาที่ฉันเพิ่ม" (courses.created_by)
  const fetchTeacherCourses = useCallback(async (username) => {
    if (!username) return;

    const toCard = (item) => ({
      id: item.id,
      subject: item.subject,
      subjectCode: item.subject_code || item.id,
      color: item.color || "#16a34a",
      level: Array.isArray(item.level) ? item.level.join(", ") : (item.level || ""),
      createdBy: item.created_by || "",
    });

    try {
      setLoading(true);

      // 1) วิชาที่ฉันสอน
      const { data: teacherData, error: teacherErr } = await supabase
        .from("course_teachers")
        .select("course_id")
        .eq("username", username);
      if (teacherErr) throw teacherErr;

      const teachingIds = (teacherData || []).map((item) => item.course_id);
      if (teachingIds.length > 0) {
        const { data: coursesData, error: coursesErr } = await supabase
          .from("courses")
          .select("*")
          .in("id", teachingIds);
        if (coursesErr) throw coursesErr;
        setTeachingCourses((coursesData || []).map(toCard));
      } else {
        setTeachingCourses([]);
      }

      // 2) วิชาที่ฉันเพิ่ม (ต้องมีคอลัมน์ created_by ในตาราง courses)
      const { data: createdData, error: createdErr } = await supabase
        .from("courses")
        .select("*")
        .eq("created_by", username);

      if (createdErr) {
        if (createdErr.code === "42703" || /created_by/i.test(createdErr.message || "")) {
          setCreatedSupported(false);
          setCreatedCourses([]);
        } else {
          throw createdErr;
        }
      } else {
        setCreatedSupported(true);
        setCreatedCourses((createdData || []).map(toCard));
      }
    } catch (err) {
      console.error("Error fetching courses:", err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // ดึงข้อมูลโปรไฟล์สดจากตาราง teachers
  useEffect(() => {
    if (!isLoggedIn) { 
      navigate("/"); 
      return; 
    }

    const fetchLiveTeacherProfile = async () => {
      try {
        const localUsername = localStorage.getItem("userName") || "";
        if (!localUsername) return;

        const { data: teacherData, error } = await supabase
          .from("teachers")
          .select("*")
          .eq("username", localUsername.trim())
          .maybeSingle();

        if (error) throw error;

        if (teacherData) {
          const fName = teacherData.first_name || "";
          const lName = teacherData.last_name || "";
          const fullName = `${fName} ${lName}`.trim();
          const rawAvatarUrl = teacherData.avatar_url || "";

          setTeacherInfo({
            name: fullName || "คุณครูผู้ดูแลระบบ",
            initial: fName ? fName.charAt(0) : "เ",
            username: localUsername.trim(),
            major: teacherData.category || "ช่างยนต์", 
            avatarUrl: rawAvatarUrl 
          });

          fetchTeacherCourses(localUsername.trim());
        }
      } catch (err) {
        console.error("Error fetching live profile:", err.message);
        setLoading(false);
      }
    };

    fetchLiveTeacherProfile();
  }, [isLoggedIn, navigate, fetchTeacherCourses]);

  // ✏️ ฟังก์ชันแก้ไขข้อมูลรายวิชา: ใช้หน้าต่างกลางเดียวกับหน้ารายวิชา (courseEditDialog.js)
  const handleEditCourse = async (course) => {
    const updated = await openEditCourseDialog(course.id);
    if (updated) fetchTeacherCourses(teacherInfo.username);
  };

  // ➕ ฟังก์ชันเพิ่มรายวิชาใหม่
  // ผู้เพิ่มจะถูกบันทึกใน created_by (แสดงในแท็บ "วิชาที่ฉันเพิ่ม")
  // ส่วนการเป็น "ผู้สอน" แยกต่างหาก: ติ๊กช่อง "ฉันเป็นผู้สอนด้วย" หรือกด "สอนวิชานี้" ภายหลัง
  const handleAddCourse = async () => {
    const { value: picked } = await Swal.fire({
      title: "➕ เพิ่มรายวิชาใหม่",
      html: `
        <div style="text-align: left; font-size: 13px; display: flex; flex-direction: column; gap: 10px; max-height: 75vh; overflow-y: auto; padding-right: 5px;">
          <div>
            <label ${LABEL_STYLE}>รหัสวิชา (เช่น 30901-2002):</label>
            <input id="swal-subject-code" class="swal2-input" placeholder="30901-2002" ${INPUT_STYLE}>
          </div>
          <div>
            <label ${LABEL_STYLE}>ชื่อรายวิชา:</label>
            <input id="swal-subject" class="swal2-input" placeholder="การเขียนโปรแกรมเชิงประยุกต์" ${INPUT_STYLE}>
          </div>
          <div>
            <label ${LABEL_STYLE}>ชื่อคุณครูผู้สอน:</label>
            <input id="swal-teacher-name" class="swal2-input" value="${esc(teacherInfo.name)}" ${INPUT_STYLE}>
          </div>
          <div style="display:flex; gap:10px;">
            <div style="flex:1;">
              <label ${LABEL_STYLE}>หมวดหมู่:</label>
              <select id="swal-category" class="swal2-select" style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;">
                ${categoryOptions("")}
              </select>
            </div>
            <div style="flex:1;">
              <label ${LABEL_STYLE}>ระดับชั้นหลัก:</label>
              <select id="swal-level" class="swal2-select" style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;">
                ${levelOptions("ปวช.1")}
              </select>
            </div>
          </div>
          ${imageFieldHtml("")}
          ${descriptionFieldsHtml()}
          <label style="display:flex; gap:8px; align-items:flex-start; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:10px 12px; font-size:12px; color:#166534; cursor:pointer;">
            <input id="swal-i-teach" type="checkbox" checked style="margin-top:3px;">
            <span>
              <b>ฉันเป็นผู้สอนวิชานี้ด้วย</b><br>
              ถ้าไม่ติ๊ก วิชานี้จะอยู่ในแท็บ "วิชาที่ฉันเพิ่ม" เท่านั้น และกด "สอนวิชานี้" ภายหลังได้
            </span>
          </label>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "บันทึกรายวิชา",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#16a34a",
      width: "550px",
      didOpen: setupCourseDialog,
      preConfirm: async () => {
        const subjectCode = document.getElementById("swal-subject-code").value.trim();
        const subject = document.getElementById("swal-subject").value.trim();
        const teacherName = document.getElementById("swal-teacher-name").value.trim();
        const category = document.getElementById("swal-category").value;
        const level = document.getElementById("swal-level").value;
        const image = document.getElementById("swal-image").value.trim();
        const { description, content, objectives, competencies } = readDescriptionFields();
        const iTeach = document.getElementById("swal-i-teach").checked;

        if (!subjectCode || !subject) {
          Swal.showValidationMessage("กรุณากรอกรหัสวิชาและชื่อรายวิชาให้ครบถ้วน");
          return false;
        }

        const newCourseId = subjectCode.replace(/\s+/g, "-").toLowerCase();

        // กันการเพิ่มรหัสซ้ำ แล้วไปทับวิชาของครูท่านอื่น
        const { data: exists, error: existsErr } = await supabase
          .from("courses")
          .select("id")
          .eq("id", newCourseId)
          .maybeSingle();
        if (existsErr) {
          Swal.showValidationMessage(`ตรวจรหัสวิชาไม่สำเร็จ: ${existsErr.message}`);
          return false;
        }
        if (exists) {
          Swal.showValidationMessage("รหัสวิชานี้มีอยู่ในระบบแล้ว กรุณาใช้รหัสอื่น หรือไปที่หน้ารายวิชาเพื่อกด \"สอนวิชานี้\"");
          return false;
        }

        return {
          iTeach,
          teacherName: teacherName || teacherInfo.name,
          course: {
            id: newCourseId,
            subject_code: subjectCode,
            subject: subject,
            teacher: teacherName || teacherInfo.name,
            category: category,
            level: [level],
            description: description || "ไม่มีคำอธิบาย", // คำอธิบายสั้น (การ์ดหน้ารายวิชา)
            content: content,                               // คำอธิบายหลัก (หน้ารายละเอียดวิชา)
            objectives: objectives,                         // จุดประสงค์รายวิชา
            competencies: competencies,                     // สมรรถนะรายวิชา
            image: image || FALLBACK_IMAGE,
            color: "#16a34a",
            ...(createdSupported ? { created_by: teacherInfo.username } : {}),
          },
        };
      }
    });

    if (!picked) return;

    try {
      Swal.showLoading();
      const { error: courseErr } = await supabase.from("courses").insert([picked.course]);
      if (courseErr) throw courseErr;

      if (picked.iTeach) {
        const { error: teachErr } = await supabase.from("course_teachers").insert([{
          username: teacherInfo.username,
          course_id: picked.course.id,
          teacher_name: picked.teacherName,
        }]);
        if (teachErr) throw teachErr;
      }

      await Swal.fire({
        icon: "success",
        title: "เพิ่มรายวิชาสำเร็จ!",
        text: picked.iTeach ? "บันทึกแล้ว: คุณเป็นผู้เพิ่มและเป็นผู้สอนวิชานี้" : "บันทึกแล้ว: คุณเป็นผู้เพิ่มวิชานี้ (ยังไม่ได้ลงชื่อสอน)",
        timer: 1800,
        showConfirmButton: false,
      });
      setActiveTab("created");
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  // 📅 เพิ่มตารางเรียน: เลือกชั้น + สาขา + แนบรูป → นักเรียนชั้น/สาขานั้นเห็นที่ ProfilePage ทันที
  const handleAddSchedule = async () => {
    const selectStyle = 'style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;"';

    const { value: picked } = await Swal.fire({
      title: "📅 เพิ่มตารางเรียน",
      html: `
        <div style="text-align:left; font-size:13px; display:flex; flex-direction:column; gap:12px;">
          <div>
            <label ${LABEL_STYLE}>ระดับชั้น:</label>
            <select id="swal-sch-level" class="swal2-select" ${selectStyle}>
              ${SCHEDULE_LEVELS.map((l) => `<option value="${l.id}">${l.id}</option>`).join("")}
            </select>
          </div>
          <div>
            <label ${LABEL_STYLE}>สาขาวิชา:</label>
            <select id="swal-sch-major" class="swal2-select" ${selectStyle}>
              ${Object.entries(SCHEDULE_MAJORS).map(([v, label]) => `<option value="${v}">${label}</option>`).join("")}
            </select>
          </div>
          <div>
            <label ${LABEL_STYLE}>รูปตารางเรียน (PNG / JPG / WEBP ไม่เกิน ${SCHEDULE_MAX_MB} MB):</label>
            <input id="swal-sch-file" type="file" accept="image/png,image/jpeg,image/webp" style="width:100%; margin-top:4px; font-size:13px;">
          </div>
          <p style="margin:0; font-size:12px; color:#b45309; background:#fffbeb; border:1px solid #fde68a; border-radius:8px; padding:8px 10px;">
            ⚠️ ถ้าชั้นและสาขานี้มีตารางอยู่แล้ว รูปใหม่จะแทนที่รูปเดิม
          </p>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "อัปโหลดตารางเรียน",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#16a34a",
      width: "480px",
      preConfirm: () => {
        const level = document.getElementById("swal-sch-level").value;
        const major = document.getElementById("swal-sch-major").value;
        const file = document.getElementById("swal-sch-file").files?.[0];

        if (!file) {
          Swal.showValidationMessage("กรุณาเลือกไฟล์รูปตารางเรียน");
          return false;
        }
        if (!SCHEDULE_TYPES.includes(file.type)) {
          Swal.showValidationMessage("กรุณาเลือกรูป PNG, JPG หรือ WEBP");
          return false;
        }
        if (file.size > SCHEDULE_MAX_MB * 1024 * 1024) {
          Swal.showValidationMessage(`ขนาดไฟล์ต้องไม่เกิน ${SCHEDULE_MAX_MB} MB`);
          return false;
        }
        return { level, major, file };
      }
    });

    if (!picked) return;

    const { level, major, file } = picked;
    const levelKey = SCHEDULE_LEVELS.find((l) => l.id === level).key;
    const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const path = `${levelKey}/${major}-${Date.now()}.${ext}`; // ชื่อไม่ซ้ำ ไม่ติดแคชรูปเก่า

    try {
      Swal.fire({ title: "กำลังอัปโหลด...", allowOutsideClick: false, didOpen: () => Swal.showLoading() });

      // หารูปเก่าของชั้น/สาขาเดียวกัน เพื่อลบทิ้งหลังอัปโหลดใหม่สำเร็จ
      const { data: existing } = await supabase
        .from("class_schedules")
        .select("storage_path")
        .eq("level", level)
        .eq("major", major)
        .maybeSingle();

      const { error: upErr } = await supabase.storage
        .from(SCHEDULE_BUCKET)
        .upload(path, file, { contentType: file.type, cacheControl: "3600" });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from(SCHEDULE_BUCKET).getPublicUrl(path);

      const { error: dbErr } = await supabase.from("class_schedules").upsert(
        {
          level,
          major,
          image_url: pub.publicUrl,
          storage_path: path,
          updated_by: teacherInfo.username,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "level,major" }
      );
      if (dbErr) {
        await supabase.storage.from(SCHEDULE_BUCKET).remove([path]); // เก็บกวาดไฟล์ที่เพิ่งอัปโหลด
        throw dbErr;
      }

      if (existing?.storage_path) {
        await supabase.storage.from(SCHEDULE_BUCKET).remove([existing.storage_path]);
      }

      Swal.fire({
        icon: "success",
        title: "อัปโหลดตารางเรียนสำเร็จ",
        text: `${level} · ${SCHEDULE_MAJORS[major]}`,
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire("อัปโหลดไม่สำเร็จ", err.message, "error");
    }
  };

  // 🗑️ ลบรายวิชา: ใช้ได้เฉพาะวิชาในแท็บ "วิชาที่ฉันเพิ่ม" (ผู้เพิ่มเท่านั้น)
  const handleDeleteCourse = async (course) => {
    // ตรวจนักเรียนที่ลงทะเบียน และครูท่านอื่นที่สอนอยู่ เพื่อเตือนก่อนลบ
    const [enrollRes, othersRes] = await Promise.all([
      supabase.from("enrollments").select("course_id", { count: "exact", head: true }).eq("course_id", course.id),
      supabase.from("course_teachers").select("course_id", { count: "exact", head: true }).eq("course_id", course.id).neq("username", teacherInfo.username),
    ]);
    const enrollCount = enrollRes.count ?? 0;
    const otherTeachers = othersRes.count ?? 0;

    const warnings = [];
    if (enrollCount > 0) warnings.push(`มีนักเรียนลงทะเบียนวิชานี้แล้ว <b>${enrollCount}</b> คน`);
    if (otherTeachers > 0) warnings.push(`มีคุณครูท่านอื่นสอนวิชานี้อยู่ <b>${otherTeachers}</b> ท่าน`);

    const result = await Swal.fire({
      title: "ยืนยันการลบรายวิชา?",
      icon: "warning",
      html: `
        <div style="font-size:14px;">ต้องการลบ <b>${esc(course.subject)}</b> ออกจากระบบทั้งหมดใช่หรือไม่?</div>
        ${warnings.length ? `<div style="margin-top:10px; text-align:left; font-size:13px; color:#b45309; background:#fffbeb; border:1px solid #fde68a; border-radius:8px; padding:8px 12px;">⚠️ ${warnings.join("<br>⚠️ ")}</div>` : ""}
        <div style="margin-top:10px; font-size:12px; color:#64748b;">หากเพียงต้องการเลิกสอน ให้ใช้ปุ่ม "เลิกสอน" ในแท็บ "วิชาที่ฉันสอน" แทน (วิชาจะไม่ถูกลบ)</div>
      `,
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, ลบวิชานี้",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    try {
      Swal.showLoading();

      // ลบรายชื่อผู้สอนของวิชานี้ทั้งหมด แล้วจึงลบตัววิชา
      const { error: err1 } = await supabase.from("course_teachers").delete().eq("course_id", course.id);
      if (err1) throw err1;

      const { error: err2 } = await supabase.from("courses").delete().eq("id", course.id);
      if (err2) throw err2;

      await Swal.fire({ icon: "success", title: "ลบรายวิชาสำเร็จ", timer: 1200, showConfirmButton: false });
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      console.error("Error deleting course:", err.message);
      Swal.fire("เกิดข้อผิดพลาด", `ไม่สามารถลบวิชาได้: ${err.message}`, "error");
    }
  };

  // 🚪 เลิกสอน: ถอนชื่อตัวเองออกจากผู้สอน (ตัววิชายังอยู่ ไม่ถูกลบ)
  const handleStopTeaching = async (course) => {
    const result = await Swal.fire({
      title: "เลิกสอนวิชานี้?",
      icon: "question",
      html: `คุณจะถูกนำออกจากรายชื่อผู้สอนของ <b>${esc(course.subject)}</b><br><small style="color:#64748b;">วิชายังอยู่ในระบบตามเดิม ไม่ถูกลบ</small>`,
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, เลิกสอน",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    try {
      const { error } = await supabase
        .from("course_teachers")
        .delete()
        .eq("course_id", course.id)
        .eq("username", teacherInfo.username);
      if (error) throw error;

      await Swal.fire({ icon: "success", title: "เลิกสอนวิชานี้แล้ว", timer: 1200, showConfirmButton: false });
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  // 👨‍🏫 ลงชื่อเป็นผู้สอนวิชาที่ฉันเพิ่ม
  const handleStartTeaching = async (course) => {
    try {
      const { data: already } = await supabase
        .from("course_teachers")
        .select("course_id")
        .eq("course_id", course.id)
        .eq("username", teacherInfo.username)
        .maybeSingle();

      if (!already) {
        const { error } = await supabase.from("course_teachers").insert([{
          username: teacherInfo.username,
          course_id: course.id,
          teacher_name: teacherInfo.name,
        }]);
        if (error) throw error;
      }

      await Swal.fire({ icon: "success", title: "ลงชื่อเป็นผู้สอนแล้ว", text: course.subject, timer: 1400, showConfirmButton: false });
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  // ── ข้อมูลสำหรับแสดงผล 2 แท็บ ──
  const teachingIds = new Set(teachingCourses.map((c) => c.id));
  const createdIds = new Set(createdCourses.map((c) => c.id));

  const tabs = [
    { key: "teaching", icon: "👨‍🏫", label: "วิชาที่ฉันสอน", count: teachingCourses.length, color: "#16a34a", light: "#f0fdf4", border: "#bbf7d0" },
    { key: "created", icon: "➕", label: "วิชาที่ฉันเพิ่ม", count: createdCourses.length, color: "#2563eb", light: "#eff6ff", border: "#bfdbfe" },
  ];
  const tab = tabs.find((t) => t.key === activeTab);
  const visibleList = activeTab === "teaching" ? teachingCourses : createdCourses;

  // ชื่อวิชา | รหัสวิชา (ชิดซ้าย อยู่ใกล้ชื่อวิชา) | ปุ่มจัดการ (ชิดขวา และกว้างพอไม่ทับกัน)
  const COURSE_GRID = `minmax(0,1.3fr) 130px minmax(${activeTab === "created" ? 460 : 340}px, 1fr)`;

  return (
    <>
      <style>{`
        .rounded-profile-preview {
          border-radius: 16px !important;
          max-height: 70vh !important;
          object-fit: contain !important;
          box-shadow: 0 10px 25px rgba(0,0,0,0.3) !important;
        }
      `}</style>

      <Navbar />
      <div style={{ display: "flex", gap: 28, width: "100%", maxWidth: "none", margin: 0, boxSizing: "border-box", padding: isMobile ? "16px" : "36px 40px", flexDirection: isMobile ? "column" : "row", alignItems: "flex-start" }}>

        {/* Sidebar ครู */}
        <aside style={{ width: isMobile ? "100%" : 280, flexShrink: 0, background: "#fff", borderRadius: 20, border: "1px solid #e2e8f0", padding: "28px 20px", textAlign: "center", boxShadow: "0 2px 12px rgba(0,0,0,0.04)", position: isMobile ? "static" : "sticky", top: 88 }}>

          <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
            {teacherInfo.avatarUrl ? (
              <div 
                onClick={handlePreviewAvatar}
                title="คลิกเพื่อดูรูปใหญ่"
                style={{ position: "relative", width: 88, height: 88, cursor: "pointer", transition: "transform 0.2s" }}
                onMouseEnter={(e) => e.currentTarget.style.transform = "scale(1.05)"}
                onMouseLeave={(e) => e.currentTarget.style.transform = "scale(1)"}
              >
                <img 
                  src={teacherInfo.avatarUrl} 
                  alt="Profile" 
                  referrerPolicy="no-referrer"
                  style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover", border: "3px solid #16a34a", display: "block" }} 
                />
                <div style={{ position: "absolute", bottom: 0, right: 0, background: "#16a34a", color: "#fff", width: 24, height: 24, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, border: "2px solid #fff" }}>
                  🔍
                </div>
              </div>
            ) : (
              <div 
                style={{ 
                  width: 88, height: 88, borderRadius: "50%", 
                  background: "linear-gradient(135deg,#16a34a,#10b981)", 
                  color: "#fff", fontSize: 32, fontWeight: 700, 
                  display: "flex", alignItems: "center", justifyContent: "center" 
                }}
              >
                {teacherInfo.initial}
              </div>
            )}
          </div>

          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", marginBottom: 4 }}>{teacherInfo.name}</h2>
          <span style={{ display: "inline-block", background: "#f0fdf4", color: "#16a34a", fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 100, marginBottom: 20 }}>
            👨‍🏫 คุณครูผู้สอนในระบบ
          </span>
          <hr style={{ border: "none", borderTop: "1px solid #f1f5f9", margin: "0 0 18px" }} />

          <div style={{ textAlign: "left", marginBottom: 14, background: "#f8fafc", padding: "12px", borderRadius: "12px", border: "1px solid #f1f5f9" }}>
            <p style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, margin: "0 0 2px" }}>สาขา / แผนกวิชา</p>
            <p style={{ fontSize: 13, fontWeight: 700, color: "#0f172a", margin: "0 0 12px 0" }}>⚡ {teacherInfo.major}</p>

            <p style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, margin: "0 0 2px" }}>วิชาที่ฉันสอน</p>
            <p style={{ fontSize: 14, fontWeight: 600, color: "#16a34a", margin: "0 0 12px 0" }}>
              👨‍🏫 {loading ? "กำลังโหลด..." : `${teachingCourses.length} วิชา`}
            </p>

            <p style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, margin: "0 0 2px" }}>วิชาที่ฉันเพิ่ม</p>
            <p style={{ fontSize: 14, fontWeight: 600, color: "#2563eb", margin: 0 }}>
              ➕ {loading ? "กำลังโหลด..." : `${createdCourses.length} วิชา`}
            </p>
          </div>

          <button
            onClick={handleAddSchedule}
            style={{
              width: "100%", padding: "10px 14px", background: "#16a34a", color: "#fff",
              border: "none", borderRadius: "12px", fontSize: "13px", fontWeight: "600",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              gap: "8px", marginBottom: "10px", boxShadow: "0 4px 12px rgba(22, 163, 74, 0.2)", transition: "all 0.2s"
            }}
          >
            📅 เพิ่มตารางเรียน
          </button>

          <button
            onClick={() => navigate("/Homepage")}
            style={{
              width: "100%", padding: "10px 14px", background: "#eff6ff", color: "#2563eb",
              border: "1px solid #bfdbfe", borderRadius: "12px", fontSize: "13px", fontWeight: "600",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              gap: "8px", marginBottom: "10px", transition: "all 0.2s"
            }}
          >
            🔗 เพิ่มลิงก์ข้อสอบ
          </button>

          <button
            onClick={handleLogout}
            style={{
              width: "100%", padding: "10px 14px", background: "#fff", color: "#ef4444",
              border: "1px solid #fecaca", borderRadius: "12px", fontSize: "13px", fontWeight: "600",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              gap: "8px", transition: "all 0.2s"
            }}
          >
            🚪 ออกจากระบบ
          </button>
        </aside>

        {/* Main Content: แยกเป็น 2 แท็บ — วิชาที่ฉันสอน / วิชาที่ฉันเพิ่ม */}
        <main style={{ flex: 1, minWidth: 0, width: "100%" }}>
          <div style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1e293b", margin: "0 0 4px" }}>วิชาของฉัน</h1>
            <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
              แยกชัดเจนระหว่าง "วิชาที่ฉันสอน" (ลงชื่อเป็นผู้สอน) และ "วิชาที่ฉันเพิ่ม" (เป็นผู้สร้างวิชาในระบบ)
            </p>
          </div>

          {/* แท็บ */}
          <div role="tablist" style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
            {tabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.key)}
                  style={{
                    flex: isMobile ? "1 1 100%" : "0 0 auto",
                    padding: "10px 18px", borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    border: `1.5px solid ${active ? t.color : "#e2e8f0"}`,
                    background: active ? t.color : "#fff",
                    color: active ? "#fff" : "#475569",
                    transition: "all 0.15s",
                  }}
                >
                  <span>{t.icon}</span>
                  {t.label}
                  <span style={{
                    minWidth: 22, padding: "0 7px", borderRadius: 999, fontSize: 12, lineHeight: "20px",
                    background: active ? "rgba(255,255,255,0.25)" : "#f1f5f9", color: active ? "#fff" : "#64748b",
                  }}>
                    {loading ? "…" : t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* คำอธิบายแท็บ + ปุ่มหลักของแท็บ */}
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap",
            padding: "12px 16px", marginBottom: 14, borderRadius: 12, background: tab.light, border: `1px solid ${tab.border}`,
          }}>
            <p style={{ margin: 0, fontSize: 13, color: "#334155", lineHeight: 1.6, flex: "1 1 280px" }}>
              {activeTab === "teaching"
                ? "วิชาที่คุณลงชื่อเป็นผู้สอน จัดการบทเรียนและแก้ไขข้อมูลได้ แต่ลบวิชาไม่ได้ (ลบได้เฉพาะผู้เพิ่มวิชา) กด \"เลิกสอน\" เพื่อถอนชื่อออก โดยวิชาไม่ถูกลบ"
                : "วิชาที่คุณเป็นผู้เพิ่มเข้าระบบ ลบวิชาได้เฉพาะที่นี่ และวิชาหนึ่งอาจมีผู้สอนเป็นคุณครูท่านอื่นก็ได้ ป้ายสีจะบอกว่าคุณลงชื่อสอนวิชานั้นแล้วหรือยัง"}
            </p>
            {activeTab === "teaching" ? (
              <button onClick={() => navigate("/courses")} style={{ ...btnStyle("#fff", "#16a34a", "#86efac"), padding: "9px 16px", fontSize: 13 }}>
                📚 ดูรายวิชาเพื่อสอน
              </button>
            ) : (
              <button
                onClick={handleAddCourse}
                style={{
                  padding: "10px 18px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 12,
                  fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                  boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
                }}
              >
                ➕ เพิ่มรายวิชาใหม่
              </button>
            )}
          </div>

          {/* กรณียังไม่มีคอลัมน์ created_by */}
          {activeTab === "created" && !createdSupported && (
            <div style={{ padding: "14px 16px", marginBottom: 14, borderRadius: 12, background: "#fffbeb", border: "1px solid #fde68a", fontSize: 13, color: "#92400e", lineHeight: 1.7 }}>
              ⚠️ ฐานข้อมูลยังไม่มีคอลัมน์ <b>created_by</b> ระบบจึงยังบอกไม่ได้ว่าใครเป็นผู้เพิ่มวิชา
              ให้ผู้ดูแลรัน SQL นี้ใน Supabase หนึ่งครั้ง:
              <code style={{ display: "block", marginTop: 6, padding: "8px 10px", background: "#fff", border: "1px solid #fde68a", borderRadius: 8, fontSize: 12, wordBreak: "break-all" }}>
                {CREATED_BY_SQL}
              </code>
            </div>
          )}

        {/* รายการวิชา */}
          <div style={{ background: isMobile ? "transparent" : "#fff", borderRadius: 16, border: isMobile ? "none" : "1px solid #e2e8f0", overflow: "hidden" }}>
            {!isMobile && !loading && visibleList.length > 0 && (
              <div style={{ padding: "12px 16px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0", display: "grid", gridTemplateColumns: COURSE_GRID, gap: 16, alignItems: "center" }}>
                <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>ชื่อรายวิชา</span>
                <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>รหัสวิชา</span>
                <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600, textAlign: "right" }}>เครื่องมือจัดการ</span>
              </div>
            )}

            {loading ? (
              <p style={{ textAlign: "center", padding: "40px 0", color: "#64748b", fontSize: 14, background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0" }}>กำลังโหลดข้อมูลรายวิชา...</p>
            ) : visibleList.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 20px", background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0" }}>
                {activeTab === "teaching" ? (
                  <>
                    <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 6px" }}>ยังไม่มีวิชาที่คุณลงชื่อเป็นผู้สอน</p>
                    <p style={{ color: "#94a3b8", fontSize: 12, margin: "0 0 16px" }}>ไปที่หน้ารายวิชาแล้วกด "สอนวิชานี้" หรือเพิ่มวิชาใหม่ในแท็บ "วิชาที่ฉันเพิ่ม"</p>
                    <button onClick={() => navigate("/courses")} style={{ padding: "8px 16px", background: "#16a34a", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                      📚 ไปหน้ารายวิชา
                    </button>
                  </>
                ) : (
                  <>
                    <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 16px" }}>คุณยังไม่ได้เพิ่มรายวิชาใหม่เข้าระบบ</p>
                    <button onClick={handleAddCourse} style={{ padding: "8px 16px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                      ➕ เริ่มเพิ่มวิชาแรกของคุณ
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 12 : 0 }}>
                {visibleList.map((course, idx) => {
                  const inCreatedTab = activeTab === "created";

                  const chips = (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 5 }}>
                      {course.level && <span style={chipStyle("#f1f5f9", "#475569")}>{course.level}</span>}
                      {inCreatedTab ? (
                        teachingIds.has(course.id)
                          ? <span style={chipStyle("#f0fdf4", "#16a34a")}>👨‍🏫 คุณสอนวิชานี้</span>
                          : <span style={chipStyle("#fffbeb", "#b45309")}>ยังไม่ได้ลงชื่อสอน</span>
                      ) : createdIds.has(course.id) ? (
                        <span style={chipStyle("#eff6ff", "#2563eb")}>➕ คุณเป็นผู้เพิ่มวิชานี้</span>
                      ) : course.createdBy ? (
                        <span style={chipStyle("#f1f5f9", "#64748b")}>เพิ่มโดย {course.createdBy}</span>
                      ) : null}
                    </div>
                  );

                  const actions = (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: isMobile ? "flex-start" : "flex-end" }}>
                      <button onClick={() => navigate(`/course/${course.id}`)} style={btnStyle("#f0fdf4", "#16a34a", "#bbf7d0")}>⚙️ จัดการบทเรียน</button>
                      <button onClick={() => handleEditCourse(course)} style={btnStyle("#fff7ed", "#c2410c", "#fed7aa")}>✏️ แก้ไขข้อมูล</button>
                      {inCreatedTab ? (
                        <>
                          {!teachingIds.has(course.id) && (
                            <button onClick={() => handleStartTeaching(course)} style={btnStyle("#eff6ff", "#2563eb", "#bfdbfe")}>👨‍🏫 สอนวิชานี้</button>
                          )}
                          <button onClick={() => handleDeleteCourse(course)} style={btnStyle("#fef2f2", "#ef4444", "#fecaca")}>🗑️ ลบวิชา</button>
                        </>
                      ) : (
                        <button onClick={() => handleStopTeaching(course)} style={btnStyle("#fff", "#64748b", "#cbd5e1")}>🚪 เลิกสอน</button>
                      )}
                    </div>
                  );

                  if (isMobile) {
                    return (
                      <div key={course.id} style={{ background: "#fff", borderRadius: 14, padding: 16, border: "1px solid #e2e8f0", borderLeft: `4px solid ${tab.color}` }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: tab.color, background: tab.light, padding: "2px 8px", borderRadius: 6 }}>
                          {course.subjectCode}
                        </span>
                        <h3 style={{ fontSize: 14, fontWeight: 700, color: "#1e293b", margin: "8px 0 0", lineHeight: 1.4 }}>{course.subject}</h3>
                        {chips}
                        <div style={{ marginTop: 12 }}>{actions}</div>
                      </div>
                    );
                  }

                  return (
                    <div key={course.id} style={{
                      display: "grid", gridTemplateColumns: COURSE_GRID, gap: 16, alignItems: "center",
                      padding: "14px 16px", background: idx % 2 === 0 ? "#fff" : "#fafafa", borderBottom: "1px solid #f1f5f9",
                    }}>
                      <div style={{ display: "flex", alignItems: "stretch", gap: 8, minWidth: 0 }}>
                        <span style={{ width: 4, borderRadius: 4, background: tab.color, flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <span title={course.subject} style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {course.subject}
                          </span>
                          {chips}
                        </div>
                      </div>
                      <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600, whiteSpace: "nowrap" }}>{course.subjectCode}</span>
                      {actions}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>

      </div>
    </>
  );
}