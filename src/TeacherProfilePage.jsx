/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";
import { logActivity } from "./activityLog";
import ExamDashboard from "./ExamDashboard";
import Pagination from "./components/Pagination";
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
  readImagePosition,
} from "./courseEditDialog";

const SCHEDULE_BUCKET = "schedules";
const SCHEDULE_MAX_MB = 5;
const SCHEDULE_TYPES = ["image/png", "image/jpeg", "image/webp"];

const SCHEDULE_LEVELS = [
  { id: "ปวช.1", key: "vc1" },
  { id: "ปวช.2", key: "vc2" },
  { id: "ปวช.3", key: "vc3" },
  { id: "ปวส.1", key: "hvc1" },
  { id: "ปวส.2", key: "hvc2" },
];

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

const COURSE_FIELDS =
  "id, subject, subject_code, color, level, created_by, teacher";

// จำนวนวิชาต่อหน้า (แท็บ "วิชาที่ฉันสอน" / "วิชาที่ฉันเพิ่ม")
const PAGE_SIZE = 8;

// เรียงวิชาใหม่ล่าสุดขึ้นก่อนด้วยคอลัมน์ created_at
// ถ้าฐานข้อมูลยังไม่มีคอลัมน์นี้ จะใช้ลำดับเดิมแทน (ไม่ error)
const newestFirst = async (build) => {
  const res = await build().order("created_at", { ascending: false });
  const missing =
    res.error &&
    (res.error.code === "42703" || /created_at/i.test(res.error.message || ""));
  return missing ? build() : res;
};

const btnStyle = (bg, color, border) => ({
  padding: "6px 11px",
  borderRadius: 8,
  border: `1px solid ${border}`,
  background: bg,
  color,
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
});

const chipStyle = (bg, color) => ({
  fontSize: 11,
  fontWeight: 700,
  padding: "2px 8px",
  borderRadius: 6,
  background: bg,
  color,
});

const CREATED_BY_SQL =
  "alter table public.courses add column if not exists created_by text;";

export default function TeacherProfilePage() {
  const navigate = useNavigate();
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";

  const [teacherInfo, setTeacherInfo] = useState({
    name: "คุณครู เทคโนโลยีวิชาชีพท่าบ่อ",
    initial: "T",
    username: "",
    major: "ช่างยนต์",
    avatarUrl: "",
  });
  const [teachingCourses, setTeachingCourses] = useState([]);
  const [createdCourses, setCreatedCourses] = useState([]);
  const [createdSupported, setCreatedSupported] = useState(true);
  const [activeTab, setActiveTab] = useState("teaching");
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 992);
  const [loading, setLoading] = useState(true);
  const [allTeachers, setAllTeachers] = useState(null);
  const [page, setPage] = useState(1);
  const [pinnedId, setPinnedId] = useState(null); // วิชาที่เพิ่งเพิ่ม ให้ขึ้นบนสุดทันที

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 992);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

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
      logActivity("logout"); // ต้องบันทึกก่อนล้าง localStorage เพื่อให้รู้ว่าเป็นใคร
      localStorage.clear();
      await Swal.fire({
        title: "ออกจากระบบสำเร็จ",
        icon: "success",
        timer: 1200,
        showConfirmButton: false,
      });
      navigate("/");
    }
  };

  const handlePreviewAvatar = () => {
    if (!teacherInfo.avatarUrl) return;
    Swal.fire({
      imageUrl: teacherInfo.avatarUrl,
      imageAlt: "Teacher Profile Large",
      showConfirmButton: false,
      showCloseButton: true,
      background: "rgba(255, 255, 255, 0.95)",
      backdrop: `rgba(0,0,0,0.8)`,
      customClass: { image: "rounded-profile-preview" },
    });
  };

  const fetchTeacherCourses = useCallback(async (username) => {
    if (!username) return;

    const toCard = (item) => ({
      id: item.id,
      subject: item.subject,
      subjectCode: item.subject_code || item.id,
      color: item.color || "#16a34a",
      level: Array.isArray(item.level)
        ? item.level.join(", ")
        : item.level || "",
      createdBy: item.created_by || "",
    });

    try {
      setLoading(true);

      const fetchTeaching = async () => {
        const { data: teacherData, error: teacherErr } = await supabase
          .from("course_teachers")
          .select("course_id")
          .eq("username", username);
        if (teacherErr) throw teacherErr;

        const teachingIds = (teacherData || []).map((item) => item.course_id);
        if (teachingIds.length === 0) return [];

        const { data: coursesData, error: coursesErr } = await newestFirst(() =>
          supabase.from("courses").select(COURSE_FIELDS).in("id", teachingIds)
        );
        if (coursesErr) throw coursesErr;
        return coursesData || [];
      };

      const [teachingRows, createdRes] = await Promise.all([
        fetchTeaching(),
        newestFirst(() =>
          supabase
            .from("courses")
            .select(COURSE_FIELDS)
            .eq("created_by", username)
        ),
      ]);

      setTeachingCourses(teachingRows.map(toCard));

      const { data: createdData, error: createdErr } = createdRes;

      if (createdErr) {
        if (
          createdErr.code === "42703" ||
          /created_by/i.test(createdErr.message || "")
        ) {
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

  const loadTeacherList = useCallback(async () => {
    const { data, error } = await supabase
      .from("teachers")
      .select("username, first_name, last_name")
      .order("first_name", { ascending: true });
    if (error) throw error;
    setAllTeachers(data || []);
    return data || [];
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      navigate("/");
      return;
    }

    const localUsername = (localStorage.getItem("userName") || "").trim();
    if (!localUsername) {
      setLoading(false);
      return;
    }

    setTeacherInfo((prev) => ({ ...prev, username: localUsername }));
    fetchTeacherCourses(localUsername);
    loadTeacherList().catch((err) =>
      console.error("Error loading teacher list:", err.message)
    );

    const fetchLiveTeacherProfile = async () => {
      try {
        const { data: teacherData, error } = await supabase
          .from("teachers")
          .select("first_name, last_name, category, avatar_url")
          .eq("username", localUsername)
          .maybeSingle();

        if (error) throw error;

        if (teacherData) {
          const fName = teacherData.first_name || "";
          const lName = teacherData.last_name || "";
          const fullName = `${fName} ${lName}`.trim();

          setTeacherInfo({
            name: fullName || "คุณครูผู้ดูแลระบบ",
            initial: fName ? fName.charAt(0) : "เ",
            username: localUsername,
            major: teacherData.category || "ช่างยนต์",
            avatarUrl: teacherData.avatar_url || "",
          });
        }
      } catch (err) {
        console.error("Error fetching live profile:", err.message);
      }
    };

    fetchLiveTeacherProfile();
  }, [isLoggedIn, navigate, fetchTeacherCourses, loadTeacherList]);

  const handleEditCourse = async (course) => {
    const updated = await openEditCourseDialog(course.id);
    if (updated) fetchTeacherCourses(teacherInfo.username);
  };

  const handleAddCourse = async () => {
    let teacherList = allTeachers;
    if (!teacherList) {
      try {
        teacherList = await loadTeacherList();
      } catch (err) {
        Swal.fire(
          "เกิดข้อผิดพลาด",
          `โหลดรายชื่อครูไม่สำเร็จ: ${err.message}`,
          "error"
        );
        return;
      }
    }
    const teacherFullName = (t) =>
      `${t.first_name || ""} ${t.last_name || ""}`.trim() || t.username;
    const teacherOptions = (teacherList || [])
      .map(
        (t) =>
          `<option value="${esc(t.username)}">${esc(
            teacherFullName(t)
          )}</option>`
      )
      .join("");

    const { value: picked } = await Swal.fire({
      title: "เพิ่มรายวิชาใหม่",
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
            <label ${LABEL_STYLE}>คุณครูผู้สอน (เลือกจากครูที่สมัครในระบบ):</label>
            <select id="swal-teacher" class="swal2-select" style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;">
              <option value="">— ยังไม่ระบุผู้สอน —</option>
              ${teacherOptions}
            </select>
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
        const subjectCode = document
          .getElementById("swal-subject-code")
          .value.trim();
        const subject = document.getElementById("swal-subject").value.trim();
        const teacherUsername = document.getElementById("swal-teacher").value;
        const selectedTeacher = (teacherList || []).find(
          (t) => t.username === teacherUsername
        );
        const teacherName = selectedTeacher
          ? teacherFullName(selectedTeacher)
          : "";
        const category = document.getElementById("swal-category").value;
        const level = document.getElementById("swal-level").value;
        const image = document.getElementById("swal-image").value.trim();
        const { description, content, objectives, competencies } =
          readDescriptionFields();

        if (!subjectCode || !subject) {
          Swal.showValidationMessage(
            "กรุณากรอกรหัสวิชาและชื่อรายวิชาให้ครบถ้วน"
          );
          return false;
        }

        const newCourseId = subjectCode.replace(/\s+/g, "-").toLowerCase();

        const { data: exists, error: existsErr } = await supabase
          .from("courses")
          .select("id")
          .eq("id", newCourseId)
          .maybeSingle();
        if (existsErr) {
          Swal.showValidationMessage(
            `ตรวจรหัสวิชาไม่สำเร็จ: ${existsErr.message}`
          );
          return false;
        }
        if (exists) {
          Swal.showValidationMessage(
            'รหัสวิชานี้มีอยู่ในระบบแล้ว กรุณาใช้รหัสอื่น หรือไปที่หน้ารายวิชาเพื่อกด "สอนวิชานี้"'
          );
          return false;
        }

        return {
          teacherUsername,
          teacherName,
          course: {
            id: newCourseId,
            subject_code: subjectCode,
            subject,
            teacher: teacherName,
            category,
            level: [level],
            description: description || "ไม่มีคำอธิบาย",
            content,
            objectives,
            competencies,
            image: image || FALLBACK_IMAGE,
image_position: readImagePosition(),
            color: "#16a34a",
            ...(createdSupported
              ? { created_by: teacherInfo.username }
              : {}),
          },
        };
      },
    });

    if (!picked) return;

    try {
      Swal.showLoading();
      const { error: courseErr } = await supabase
        .from("courses")
        .insert([picked.course]);
      if (courseErr) throw courseErr;

      if (picked.teacherUsername) {
        const { error: teachErr } = await supabase
          .from("course_teachers")
          .insert([
            {
              username: picked.teacherUsername,
              course_id: picked.course.id,
              teacher_name: picked.teacherName,
            },
          ]);
        if (teachErr) throw teachErr;
      }

      await Swal.fire({
        icon: "success",
        title: "เพิ่มรายวิชาสำเร็จ!",
        text: picked.teacherUsername
          ? `บันทึกแล้ว: ผู้สอนวิชานี้คือ ${picked.teacherName}`
          : "บันทึกแล้ว: คุณเป็นผู้เพิ่มวิชานี้ (ยังไม่ได้ระบุผู้สอน)",
        timer: 1800,
        showConfirmButton: false,
      });
      setActiveTab("created");
      setPage(1);
      setPinnedId(picked.course.id);
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  const handleAddSchedule = async () => {
    const selectStyle =
      'style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;"';

    const { value: picked } = await Swal.fire({
      title: "📅 เพิ่มตารางเรียน",
      html: `
        <div style="text-align:left; font-size:13px; display:flex; flex-direction:column; gap:12px;">
          <div>
            <label ${LABEL_STYLE}>ระดับชั้น:</label>
            <select id="swal-sch-level" class="swal2-select" ${selectStyle}>
              ${SCHEDULE_LEVELS.map(
                (l) => `<option value="${l.id}">${l.id}</option>`
              ).join("")}
            </select>
          </div>
          <div>
            <label ${LABEL_STYLE}>สาขาวิชา:</label>
            <select id="swal-sch-major" class="swal2-select" ${selectStyle}>
              ${Object.entries(SCHEDULE_MAJORS)
                .map(([v, label]) => `<option value="${v}">${label}</option>`)
                .join("")}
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
          Swal.showValidationMessage(
            `ขนาดไฟล์ต้องไม่เกิน ${SCHEDULE_MAX_MB} MB`
          );
          return false;
        }
        return { level, major, file };
      },
    });

    if (!picked) return;

    const { level, major, file } = picked;
    const levelKey = SCHEDULE_LEVELS.find((l) => l.id === level).key;
    const ext =
      (file.name.split(".").pop() || "png")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "png";
    const path = `${levelKey}/${major}-${Date.now()}.${ext}`;

    try {
      Swal.showLoading();

      const { data: existingRows } = await supabase
        .from("class_schedules")
        .select("storage_path")
        .eq("level", level)
        .eq("major", major)
        .maybeSingle();

      const { error: upErr } = await supabase.storage
        .from(SCHEDULE_BUCKET)
        .upload(path, file, {
          contentType: file.type,
          cacheControl: "3600",
        });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage
        .from(SCHEDULE_BUCKET)
        .getPublicUrl(path);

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
        await supabase.storage.from(SCHEDULE_BUCKET).remove([path]);
        throw dbErr;
      }

      if (existingRows?.storage_path) {
        await supabase.storage
          .from(SCHEDULE_BUCKET)
          .remove([existingRows.storage_path]);
      }

      await Swal.fire({
        icon: "success",
        title: "อัปโหลดตารางเรียนสำเร็จ",
        text: `${level} · ${SCHEDULE_MAJORS[major] || major}`,
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("อัปโหลดไม่สำเร็จ", err.message, "error");
    }
  };

  const handleStartTeaching = async (course) => {
    const result = await Swal.fire({
      icon: "question",
      title: "ลงชื่อเป็นผู้สอน?",
      html: `ต้องการลงชื่อสอนวิชา<br><b>${course.subject}</b> ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonColor: "#16a34a",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ยืนยัน",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    try {
      const { error } = await supabase.from("course_teachers").insert([
        {
          username: teacherInfo.username,
          course_id: course.id,
          teacher_name: teacherInfo.name,
        },
      ]);
      if (error) throw error;

      Swal.fire({
        icon: "success",
        title: "ลงชื่อสอนสำเร็จ",
        timer: 1400,
        showConfirmButton: false,
      });
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  const handleStopTeaching = async (course) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "เลิกสอนวิชานี้?",
      html: `จะถอนชื่อคุณออกจากวิชา<br><b>${course.subject}</b><br>วิชาจะไม่ถูกลบจากระบบ`,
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
        .eq("username", teacherInfo.username)
        .eq("course_id", course.id);
      if (error) throw error;

      Swal.fire({
        icon: "success",
        title: "เลิกสอนแล้ว",
        timer: 1400,
        showConfirmButton: false,
      });
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  const handleDeleteCourse = async (course) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "ลบรายวิชานี้?",
      html: `วิชา <b>${course.subject}</b> จะถูกลบถาวร พร้อมลิงก์บทเรียนทั้งหมด`,
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, ลบวิชา",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    try {
      await supabase
        .from("course_links")
        .delete()
        .eq("course_id", course.id);
      await supabase
        .from("course_teachers")
        .delete()
        .eq("course_id", course.id);
      await supabase.from("enrollments").delete().eq("course_id", course.id);

      const { error } = await supabase
        .from("courses")
        .delete()
        .eq("id", course.id);
      if (error) throw error;

      Swal.fire({
        icon: "success",
        title: "ลบวิชาแล้ว",
        timer: 1400,
        showConfirmButton: false,
      });
      fetchTeacherCourses(teacherInfo.username);
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  const teachingIds = new Set(teachingCourses.map((c) => c.id));
  const createdIds = new Set(createdCourses.map((c) => c.id));

  const tabs = [
    {
      key: "teaching",
      label: "วิชาที่ฉันสอน",
      count: teachingCourses.length,
      color: "#16a34a",
      light: "#f0fdf4",
      border: "#bbf7d0",
    },
    {
      key: "created",
      label: "วิชาที่ฉันเพิ่ม",
      count: createdCourses.length,
      color: "#2563eb",
      light: "#eff6ff",
      border: "#bfdbfe",
    },
    {
      key: "exams",
      label: "จัดการข้อสอบ",
      count: null, // ตัวเลขอยู่ในแดชบอร์ดเอง
      color: "#d97706",
      light: "#fff8eb",
      border: "#fde68a",
    },
  ];
  const tab = tabs.find((t) => t.key === activeTab);
  // วิชาที่เพิ่งเพิ่มขึ้นบนสุดเสมอ (แม้ฐานข้อมูลยังไม่มี created_at)
  const pinFirst = (list) =>
    pinnedId
      ? [
          ...list.filter((c) => c.id === pinnedId),
          ...list.filter((c) => c.id !== pinnedId),
        ]
      : list;
  const visibleList = pinFirst(
    activeTab === "teaching" ? teachingCourses : createdCourses
  );

  // แบ่งหน้า: ถ้าลบวิชาจนหน้าปัจจุบันว่าง จะถอยไปหน้าสุดท้ายที่มีข้อมูลเอง
  const pageCount = Math.max(1, Math.ceil(visibleList.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pagedList = visibleList.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const COURSE_GRID = `minmax(0,1.3fr) 130px minmax(${
    activeTab === "created" ? 460 : 340
  }px, 1fr)`;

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
      <div
        style={{
          display: "flex",
          gap: 28,
          width: "100%",
          maxWidth: "none",
          margin: 0,
          boxSizing: "border-box",
          padding: isMobile ? "16px" : "36px 40px",
          flexDirection: isMobile ? "column" : "row",
          alignItems: "flex-start",
        }}
      >
        {/* Sidebar */}
        <aside
          style={{
            width: isMobile ? "100%" : 280,
            flexShrink: 0,
            background: "#fff",
            borderRadius: 20,
            border: "1px solid #e2e8f0",
            padding: "28px 20px",
            textAlign: "center",
            boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
            position: isMobile ? "static" : "sticky",
            top: 88,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: "16px",
            }}
          >
            {teacherInfo.avatarUrl ? (
              <div
                onClick={handlePreviewAvatar}
                title="คลิกเพื่อดูรูปใหญ่"
                style={{
                  position: "relative",
                  width: 88,
                  height: 88,
                  cursor: "pointer",
                  transition: "transform 0.2s",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.transform = "scale(1.05)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.transform = "scale(1)")
                }
              >
                <img
                  src={teacherInfo.avatarUrl}
                  alt="Profile"
                  referrerPolicy="no-referrer"
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: "3px solid #16a34a",
                    display: "block",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    bottom: 0,
                    right: 0,
                    background: "#16a34a",
                    color: "#fff",
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    border: "2px solid #fff",
                  }}
                >
                  🔍
                </div>
              </div>
            ) : (
              <div
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: "50%",
                  background: "linear-gradient(135deg,#16a34a,#10b981)",
                  color: "#fff",
                  fontSize: 32,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {teacherInfo.initial}
              </div>
            )}
          </div>

          <h2
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: "#1e293b",
              marginBottom: 4,
            }}
          >
            {teacherInfo.name}
          </h2>
          <span
            style={{
              display: "inline-block",
              background: "#f0fdf4",
              color: "#16a34a",
              fontSize: 11,
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: 100,
              marginBottom: 20,
            }}
          >
            คุณครูผู้สอนในระบบ
          </span>
          <hr
            style={{
              border: "none",
              borderTop: "1px solid #f1f5f9",
              margin: "0 0 18px",
            }}
          />

          <div
            style={{
              textAlign: "left",
              marginBottom: 14,
              background: "#f8fafc",
              padding: "12px",
              borderRadius: "12px",
              border: "1px solid #f1f5f9",
            }}
          >
            <p
              style={{
                fontSize: 11,
                color: "#94a3b8",
                fontWeight: 600,
                margin: "0 0 2px",
              }}
            >
              สาขา / แผนกวิชา
            </p>
            <p
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#0f172a",
                margin: "0 0 12px 0",
              }}
            >
              {teacherInfo.major}
            </p>

            <p
              style={{
                fontSize: 11,
                color: "#94a3b8",
                fontWeight: 600,
                margin: "0 0 2px",
              }}
            >
              วิชาที่ฉันสอน
            </p>
            <p
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "#16a34a",
                margin: "0 0 12px 0",
              }}
            >
              {" "}
              {loading ? "กำลังโหลด..." : `${teachingCourses.length} วิชา`}
            </p>

            <p
              style={{
                fontSize: 11,
                color: "#94a3b8",
                fontWeight: 600,
                margin: "0 0 2px",
              }}
            >
              วิชาที่ฉันเพิ่ม
            </p>
            <p
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "#2563eb",
                margin: 0,
              }}
            >
              {loading ? "กำลังโหลด..." : `${createdCourses.length} วิชา`}
            </p>
          </div>

          <button
            onClick={handleAddSchedule}
            style={{
              width: "100%",
              padding: "10px 14px",
              background: "#16a34a",
              color: "#fff",
              border: "none",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              marginBottom: "10px",
              boxShadow: "0 4px 12px rgba(22, 163, 74, 0.2)",
              transition: "all 0.2s",
            }}
          >
            เพิ่มตารางเรียน
          </button>

          <button
            onClick={() => {
              setActiveTab("exams");
              setPage(1);
              if (isMobile) {
                document
                  .getElementById("teacher-main")
                  ?.scrollIntoView({ behavior: "smooth" });
              }
            }}
            style={{
              width: "100%",
              padding: "10px 14px",
              background: activeTab === "exams" ? "#d97706" : "#fff8eb",
              color: activeTab === "exams" ? "#fff" : "#d97706",
              border: "1px solid #fde68a",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              marginBottom: "10px",
              transition: "all 0.2s",
            }}
          >
            📋 จัดการข้อสอบ
          </button>

          <button
            onClick={() => window.open("/attendance", "_blank")}
            style={{
              width: "100%",
              padding: "10px 14px",
              background: "#2563eb",
              color: "#fff",
              border: "none",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: "700",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              marginBottom: "10px",
              transition: "all 0.2s",
            }}
          >
            📋 เช็คชื่อนักเรียน
          </button>

          <button
            onClick={() => window.open("/login-history", "_blank")}
            style={{
              width: "100%",
              padding: "10px 14px",
              background: "#fff",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              marginBottom: "10px",
              transition: "all 0.2s",
            }}
          >
            🕘 ประวัติการใช้งาน
          </button>

          <button
            onClick={handleLogout}
            style={{
              width: "100%",
              padding: "10px 14px",
              background: "#fff",
              color: "#ef4444",
              border: "1px solid #fecaca",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              transition: "all 0.2s",
            }}
          >
            ออกจากระบบ
          </button>
        </aside>

        {/* Main */}
        <main id="teacher-main" style={{ flex: 1, minWidth: 0, width: "100%" }}>
          <div style={{ marginBottom: 16 }}>
            <h1
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: "#1e293b",
                margin: "0 0 4px",
              }}
            >
              {activeTab === "exams" ? "จัดการข้อสอบ" : "วิชาของฉัน"}
            </h1>
            <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
              {activeTab === "exams"
                ? "เพิ่ม แก้ไข เปิด/ปิดการสอบ กลางภาคและปลายภาคได้จากที่นี่ ไม่ต้องเข้าหน้าข้อสอบ"
                : 'แยกชัดเจนระหว่าง "วิชาที่ฉันสอน" (ลงชื่อเป็นผู้สอน) และ "วิชาที่ฉันเพิ่ม" (เป็นผู้สร้างวิชาในระบบ)'}
            </p>
          </div>

          <div
            role="tablist"
            style={{
              display: "flex",
              gap: 8,
              marginBottom: 14,
              flexWrap: "wrap",
            }}
          >
            {tabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(t.key);
                    setPage(1);
                  }}
                  style={{
                    flex: isMobile ? "1 1 100%" : "0 0 auto",
                    padding: "10px 18px",
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    border: `1.5px solid ${active ? t.color : "#e2e8f0"}`,
                    background: active ? t.color : "#fff",
                    color: active ? "#fff" : "#475569",
                    transition: "all 0.15s",
                  }}
                >
                  <span>{t.icon}</span>
                  {t.label}
                  {t.count != null && (
                  <span
                    style={{
                      minWidth: 22,
                      padding: "0 7px",
                      borderRadius: 999,
                      fontSize: 12,
                      lineHeight: "20px",
                      background: active
                        ? "rgba(255,255,255,0.25)"
                        : "#f1f5f9",
                      color: active ? "#fff" : "#64748b",
                    }}
                  >
                    {loading ? "…" : t.count}
                  </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeTab === "exams" ? (
            <ExamDashboard isMobile={isMobile} />
          ) : (
            <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              padding: "12px 16px",
              marginBottom: 14,
              borderRadius: 12,
              background: tab.light,
              border: `1px solid ${tab.border}`,
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "#334155",
                lineHeight: 1.6,
                flex: "1 1 280px",
              }}
            >
              {activeTab === "teaching"
                ? 'วิชาที่คุณลงชื่อเป็นผู้สอน จัดการบทเรียนและแก้ไขข้อมูลได้ แต่ลบวิชาไม่ได้ (ลบได้เฉพาะผู้เพิ่มวิชา) กด "เลิกสอน" เพื่อถอนชื่อออก โดยวิชาไม่ถูกลบ'
                : "วิชาที่คุณเป็นผู้เพิ่มเข้าระบบ ลบวิชาได้เฉพาะที่นี่ และวิชาหนึ่งอาจมีผู้สอนเป็นคุณครูท่านอื่นก็ได้ ป้ายสีจะบอกว่าคุณลงชื่อสอนวิชานั้นแล้วหรือยัง"}
            </p>
            {activeTab === "teaching" ? (
              <button
                onClick={() => navigate("/courses")}
                style={{
                  ...btnStyle("#fff", "#16a34a", "#86efac"),
                  padding: "9px 16px",
                  fontSize: 13,
                }}
              >
                ดูรายวิชาเพื่อสอน
              </button>
            ) : (
              <button
                onClick={handleAddCourse}
                style={{
                  padding: "10px 18px",
                  background: "#2563eb",
                  color: "#fff",
                  border: "none",
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
                }}
              >
                เพิ่มรายวิชาใหม่
              </button>
            )}
          </div>

          {activeTab === "created" && !createdSupported && (
            <div
              style={{
                padding: "14px 16px",
                marginBottom: 14,
                borderRadius: 12,
                background: "#fffbeb",
                border: "1px solid #fde68a",
                fontSize: 13,
                color: "#92400e",
                lineHeight: 1.7,
              }}
            >
              ⚠️ ฐานข้อมูลยังไม่มีคอลัมน์ <b>created_by</b>{" "}
              ระบบจึงยังบอกไม่ได้ว่าใครเป็นผู้เพิ่มวิชา ให้ผู้ดูแลรัน SQL
              นี้ใน Supabase หนึ่งครั้ง:
              <code
                style={{
                  display: "block",
                  marginTop: 6,
                  padding: "8px 10px",
                  background: "#fff",
                  border: "1px solid #fde68a",
                  borderRadius: 8,
                  fontSize: 12,
                  wordBreak: "break-all",
                }}
              >
                {CREATED_BY_SQL}
              </code>
            </div>
          )}

          <div
            style={{
              background: isMobile ? "transparent" : "#fff",
              borderRadius: 16,
              border: isMobile ? "none" : "1px solid #e2e8f0",
              overflow: "hidden",
            }}
          >
            {!isMobile && !loading && visibleList.length > 0 && (
              <div
                style={{
                  padding: "12px 16px",
                  background: "#f8fafc",
                  borderBottom: "1px solid #e2e8f0",
                  display: "grid",
                  gridTemplateColumns: COURSE_GRID,
                  gap: 16,
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    color: "#64748b",
                    fontWeight: 600,
                  }}
                >
                  ชื่อรายวิชา
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: "#64748b",
                    fontWeight: 600,
                  }}
                >
                  รหัสวิชา
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: "#64748b",
                    fontWeight: 600,
                    textAlign: "right",
                  }}
                >
                  เครื่องมือจัดการ
                </span>
              </div>
            )}

            {loading ? (
              <p
                style={{
                  textAlign: "center",
                  padding: "40px 0",
                  color: "#64748b",
                  fontSize: 14,
                  background: "#fff",
                  borderRadius: 16,
                  border: "1px solid #e2e8f0",
                }}
              >
                กำลังโหลดข้อมูลรายวิชา...
              </p>
            ) : visibleList.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "40px 20px",
                  background: "#fff",
                  borderRadius: 16,
                  border: "1px solid #e2e8f0",
                }}
              >
                {activeTab === "teaching" ? (
                  <>
                    <p
                      style={{
                        color: "#64748b",
                        fontSize: 14,
                        margin: "0 0 6px",
                      }}
                    >
                      ยังไม่มีวิชาที่คุณลงชื่อเป็นผู้สอน
                    </p>
                    <p
                      style={{
                        color: "#94a3b8",
                        fontSize: 12,
                        margin: "0 0 16px",
                      }}
                    >
                      ไปที่หน้ารายวิชาแล้วกด "สอนวิชานี้"
                      หรือเพิ่มวิชาใหม่ในแท็บ "วิชาที่ฉันเพิ่ม"
                    </p>
                    <button
                      onClick={() => navigate("/courses")}
                      style={{
                        padding: "8px 16px",
                        background: "#16a34a",
                        color: "#fff",
                        border: "none",
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      ไปหน้ารายวิชา
                    </button>
                  </>
                ) : (
                  <>
                    <p
                      style={{
                        color: "#64748b",
                        fontSize: 14,
                        margin: "0 0 16px",
                      }}
                    >
                      คุณยังไม่ได้เพิ่มรายวิชาใหม่เข้าระบบ
                    </p>
                    <button
                      onClick={handleAddCourse}
                      style={{
                        padding: "8px 16px",
                        background: "#2563eb",
                        color: "#fff",
                        border: "none",
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      เริ่มเพิ่มวิชาแรกของคุณ
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: isMobile ? 12 : 0,
                }}
              >
                {pagedList.map((course, idx) => {
                  const inCreatedTab = activeTab === "created";

                  const chips = (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 6,
                        marginTop: 5,
                      }}
                    >
                      {course.level && (
                        <span style={chipStyle("#f1f5f9", "#475569")}>
                          {course.level}
                        </span>
                      )}
                      {inCreatedTab ? (
                        teachingIds.has(course.id) ? (
                          <span style={chipStyle("#f0fdf4", "#16a34a")}>
                            คุณสอนวิชานี้
                          </span>
                        ) : (
                          <span style={chipStyle("#fffbeb", "#b45309")}>
                            ยังไม่ได้ลงชื่อสอน
                          </span>
                        )
                      ) : createdIds.has(course.id) ? (
                        <span style={chipStyle("#eff6ff", "#2563eb")}>
                          คุณเป็นผู้เพิ่มวิชานี้
                        </span>
                      ) : course.createdBy ? (
                        <span style={chipStyle("#f1f5f9", "#64748b")}>
                          เพิ่มโดย {course.createdBy}
                        </span>
                      ) : null}
                    </div>
                  );

                  const actions = (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 6,
                        justifyContent: isMobile ? "flex-start" : "flex-end",
                      }}
                    >
                      <button
                        onClick={() => navigate(`/course/${course.id}`)}
                        style={btnStyle("#f0fdf4", "#16a34a", "#bbf7d0")}
                      >
                        จัดการบทเรียน
                      </button>
                      <button
                        onClick={() => handleEditCourse(course)}
                        style={btnStyle("#fff7ed", "#c2410c", "#fed7aa")}
                      >
                        แก้ไขข้อมูล
                      </button>
                      {inCreatedTab ? (
                        <>
                          {!teachingIds.has(course.id) && (
                            <button
                              onClick={() => handleStartTeaching(course)}
                              style={btnStyle(
                                "#eff6ff",
                                "#2563eb",
                                "#bfdbfe"
                              )}
                            >
                              สอนวิชานี้
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteCourse(course)}
                            style={btnStyle(
                              "#fef2f2",
                              "#ef4444",
                              "#fecaca"
                            )}
                          >
                            ลบวิชา
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handleStopTeaching(course)}
                          style={btnStyle("#fff", "#64748b", "#cbd5e1")}
                        >
                          เลิกสอน
                        </button>
                      )}
                    </div>
                  );

                  if (isMobile) {
                    return (
                      <div
                        key={course.id}
                        style={{
                          background: "#fff",
                          borderRadius: 14,
                          padding: 16,
                          border: "1px solid #e2e8f0",
                          borderLeft: `4px solid ${tab.color}`,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: tab.color,
                            background: tab.light,
                            padding: "2px 8px",
                            borderRadius: 6,
                          }}
                        >
                          {course.subjectCode}
                        </span>
                        <h3
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color: "#1e293b",
                            margin: "8px 0 0",
                            lineHeight: 1.4,
                          }}
                        >
                          {course.subject}
                        </h3>
                        {chips}
                        <div style={{ marginTop: 12 }}>{actions}</div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={course.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: COURSE_GRID,
                        gap: 16,
                        alignItems: "center",
                        padding: "14px 16px",
                        background: idx % 2 === 0 ? "#fff" : "#fafafa",
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "stretch",
                          gap: 8,
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            width: 4,
                            borderRadius: 4,
                            background: tab.color,
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <span
                            title={course.subject}
                            style={{
                              display: "block",
                              fontSize: 13,
                              fontWeight: 600,
                              color: "#1e293b",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {course.subject}
                          </span>
                          {chips}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 12,
                          color: "#64748b",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {course.subjectCode}
                      </span>
                      {actions}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!loading && (
            <Pagination
              page={safePage}
              total={visibleList.length}
              pageSize={PAGE_SIZE}
              onChange={setPage}
              accent={tab.color}
            />
          )}
            </>
          )}
        </main>
      </div>
    </>
  );
}