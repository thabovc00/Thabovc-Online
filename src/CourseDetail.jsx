/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";

const DEFAULT_LESSONS = [
  { title: "บทที่ 1: แนะนำบทเรียนเบื้องต้น" },
  { title: "บทที่ 2: เนื้อหาหลักประจำวิชา" },
];

const MAX_LESSONS = 10;

// ตรวจลิงก์ที่ครูวาง: เติม https:// ให้ถ้าลืมพิมพ์ และรับเฉพาะ http/https (กัน javascript: ฯลฯ)
// คืนค่าลิงก์ที่ใช้ได้ หรือ "" ถ้าไม่ถูกต้อง
const normalizeLinkUrl = (raw) => {
  const text = String(raw || "").trim();
  if (!text) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
};

const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 155"><rect width="120" height="155" fill="#e2e8f0"/><circle cx="60" cy="58" r="26" fill="#94a3b8"/><path d="M12 155c0-30 22-50 48-50s48 20 48 50z" fill="#94a3b8"/></svg>`
  );

export default function CourseDetail() {
  const { courseId } = useParams();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [loadingCourse, setLoadingCourse] = useState(true);
  const [teachers, setTeachers] = useState([]);

  const [isLoggedIn] = useState(localStorage.getItem("isLoggedIn") === "true");
  const [registeredCourses, setRegisteredCourses] = useState([]);

  const [userRole] = useState(localStorage.getItem("userRole") || "student");
  const [currentUsername] = useState(localStorage.getItem("userName") || "");

  const [dbLessons, setDbLessons] = useState({});
  const [editLessons, setEditLessons] = useState({});
  const [courseLessons, setCourseLessons] = useState([]);

  const [editContent, setEditContent] = useState("");
  const [editObjectives, setEditObjectives] = useState("");
  const [editCompetencies, setEditCompetencies] = useState("");

  const [isEditing, setIsEditing] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 992);
  const [savingLesson, setSavingLesson] = useState(null);
  const [editingLesson, setEditingLesson] = useState(null); // บทที่กำลังแก้ไขแบบเร็ว (ไม่ต้องเปิดโหมดแก้ไขทั้งหน้า)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 992);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    let cancelled = false;

    window.scrollTo(0, 0);
    setLoadingCourse(true);
    setCourse(null);
    setTeachers([]);
    setDbLessons({});
    setEditLessons({});
    setRegisteredCourses([]);

    const coursePromise = supabase
      .from("courses")
      .select(
        "id, subject, subject_code, category, teacher, color, content, objectives, competencies, lessons, image, created_by"
      )
      .eq("id", courseId)
      .maybeSingle()
      .then((res) => res);

    const fetchCourseDetail = async () => {
      try {
        const { data, error } = await coursePromise;
        if (error) throw error;
        if (cancelled) return;

        if (data) {
          setCourse(data);
          setCourseLessons(data.lessons || DEFAULT_LESSONS);
          setEditContent(data.content || "");
          setEditObjectives(data.objectives || "");
          setEditCompetencies(data.competencies || "");
        }
      } catch (err) {
        if (!cancelled) console.error("Error fetching course detail:", err.message);
      } finally {
        if (!cancelled) setLoadingCourse(false);
      }
    };

    // ดึงครูเฉพาะที่ผูกใน course_teachers — ไม่ดึง teachers ทั้งตาราง
    const fetchCourseTeachers = async () => {
      try {
        const { data: ctData, error: ctErr } = await supabase
          .from("course_teachers")
          .select("username")
          .eq("course_id", courseId);

        if (ctErr) throw ctErr;
        if (cancelled) return;

        const usernames = [
          ...new Set((ctData || []).map((r) => r.username).filter(Boolean)),
        ];

        if (usernames.length === 0) return;

        const { data: rows, error: rowsError } = await supabase
          .from("teachers")
          .select("username, first_name, last_name, avatar_url")
          .in("username", usernames);

        if (rowsError) throw rowsError;
        if (cancelled) return;

        const toTeacher = (t) => ({
          username: t.username,
          name: `${t.first_name || ""} ${t.last_name || ""}`.trim() || t.username,
          avatarUrl: t.avatar_url || "",
        });

        setTeachers(
          (rows || [])
            .map(toTeacher)
            .sort(
              (a, b) =>
                usernames.indexOf(a.username) - usernames.indexOf(b.username)
            )
        );
      } catch (err) {
        if (!cancelled)
          console.error("Error fetching course teachers:", err.message);
      }
    };

    // เฉพาะนักเรียนที่ล็อกอิน
    const fetchRegisteredCourses = async () => {
      if (!isLoggedIn || !currentUsername || userRole !== "student") return;

      try {
        const { data, error } = await supabase
          .from("enrollments")
          .select("course_id")
          .eq("username", currentUsername);

        if (error) throw error;
        if (!cancelled && data) {
          setRegisteredCourses(data.map((item) => item.course_id));
        }
      } catch (err) {
        if (!cancelled)
          console.error("Error fetching enrollments:", err.message);
      }
    };

    const fetchDynamicLessons = async () => {
      try {
        const { data, error } = await supabase
          .from("course_links")
          .select("lesson_number, url, title, quiz_url")
          .eq("course_id", courseId);

        if (error) throw error;
        if (cancelled || !data) return;

        const lessonsMap = {};
        data.forEach((item) => {
          lessonsMap[item.lesson_number] = {
            url: item.url || "",
            title: item.title || "",
            quiz_url: item.quiz_url || "",
          };
        });

        setDbLessons(lessonsMap);
        setEditLessons(lessonsMap);
      } catch (err) {
        if (!cancelled)
          console.error("Error fetching dynamic lessons:", err.message);
      }
    };

    fetchCourseDetail();
    fetchCourseTeachers();
    fetchRegisteredCourses();
    fetchDynamicLessons();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, courseId, currentUsername, userRole]);

  if (loadingCourse) {
    return (
      <div
        style={{
          padding: 100,
          textAlign: "center",
          fontSize: 18,
          color: "#64748b",
        }}
      >
        กำลังโหลดข้อมูลรายวิชา...
      </div>
    );
  }

  if (!course) {
    return (
      <div style={{ padding: 100, textAlign: "center", fontSize: 20 }}>
        ไม่พบรายวิชาที่ท่านต้องการในระบบ
      </div>
    );
  }

  const isRegistered = registeredCourses.includes(course.id);

  // ครูแก้ไขได้เฉพาะวิชาที่ตัวเองถูกผูก หรือเป็นผู้สร้างวิชา
  const isTeacherOfThisCourse =
    userRole === "teacher" &&
    (teachers.some((t) => t.username === currentUsername) ||
      course.created_by === currentUsername);

  const courseColor = course.color || "#2563eb";

  const sidebarTeachers =
    teachers.length > 0
      ? teachers
      : [
          {
            username: "",
            name: course.teacher || "ยังไม่ระบุผู้สอน",
            avatarUrl: "",
          },
        ];
  const teacherNames = sidebarTeachers.map((t) => t.name).join(", ");

  const infoFields = [
    {
      key: "content",
      icon: "📌",
      title: "คำอธิบายรายวิชา",
      value: course.content,
      empty: "ยังไม่ได้ระบุคำอธิบายรายวิชา",
      edit: editContent,
      setEdit: setEditContent,
      placeholder: "",
    },
    {
      key: "objectives",
      icon: "🎯",
      title: "จุดประสงค์รายวิชา",
      value: course.objectives,
      empty: "ยังไม่ได้ระบุจุดประสงค์รายวิชา",
      edit: editObjectives,
      setEdit: setEditObjectives,
      placeholder: "พิมพ์ได้หลายข้อ ขึ้นบรรทัดใหม่เพื่อแยกแต่ละข้อ",
    },
    {
      key: "competencies",
      icon: "⚡",
      title: "สมรรถนะรายวิชา",
      value: course.competencies,
      empty: "ยังไม่ได้ระบุสมรรถนะรายวิชา",
      edit: editCompetencies,
      setEdit: setEditCompetencies,
      placeholder: "พิมพ์ได้หลายข้อ ขึ้นบรรทัดใหม่เพื่อแยกแต่ละข้อ",
    },
  ];

  const teacherContactTitle = dbLessons[99]?.title || "ติดต่อสอบถามคุณครู";
  const teacherContactLink = dbLessons[99]?.url || "";

  const handleContactTeacher = () => {
    if (teacherContactLink) {
      window.open(teacherContactLink, "_blank");
    } else {
      Swal.fire({
        title: "ไม่พบข้อมูลการติดต่อ",
        text: "คุณครูประจำวิชายังไม่ได้แนบช่องทางการติดต่อไว้ครับ",
        icon: "info",
      });
    }
  };

  const handleRegister = () => {
    if (!isLoggedIn) {
      Swal.fire({
        icon: "warning",
        title: "กรุณาเข้าสู่ระบบก่อน",
        confirmButtonText: "ไปหน้าล็อกอิน",
        showCancelButton: true,
      }).then((res) => {
        if (res.isConfirmed) navigate("/login");
      });
      return;
    }

    Swal.fire({
      icon: "info",
      title: "ยังไม่ได้ลงทะเบียนวิชานี้",
      text: "กรุณาลงทะเบียนเรียนวิชานี้ก่อน จึงจะเข้าเรียนได้",
      confirmButtonText: "ไปหน้าลงทะเบียน",
      showCancelButton: true,
      cancelButtonText: "ปิด",
    }).then((res) => {
      if (res.isConfirmed) navigate("/courses");
    });
  };

  const handleSaveLesson = async (index) => {
    const lesson = courseLessons[index];
    const row = {
      course_id: course.id,
      lesson_number: index,
      url: editLessons[index]?.url ?? dbLessons[index]?.url ?? "",
      title:
        editLessons[index]?.title ??
        dbLessons[index]?.title ??
        lesson.title,
      quiz_url:
        editLessons[index]?.quiz_url ?? dbLessons[index]?.quiz_url ?? "",
    };

    try {
      setSavingLesson(index);

      const { error: courseErr } = await supabase
        .from("courses")
        .update({ lessons: courseLessons })
        .eq("id", course.id);
      if (courseErr) throw courseErr;

      const { error: linkErr } = await supabase
        .from("course_links")
        .upsert([row], { onConflict: "course_id,lesson_number" });
      if (linkErr) throw linkErr;

      setDbLessons((prev) => ({
        ...prev,
        [index]: { url: row.url, title: row.title, quiz_url: row.quiz_url },
      }));
      setCourse((prev) => ({ ...prev, lessons: courseLessons }));
      setEditingLesson(null);

      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: `บันทึกบทที่ ${index + 1} แล้ว`,
        showConfirmButton: false,
        timer: 1500,
      });
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    } finally {
      setSavingLesson(null);
    }
  };

  const handleAddLesson = () => {
    if (courseLessons.length >= MAX_LESSONS) {
      Swal.fire(
        "เพิ่มบทไม่ได้",
        `รายวิชาหนึ่งมีได้สูงสุด ${MAX_LESSONS} บท`,
        "info"
      );
      return;
    }
    setCourseLessons([
      ...courseLessons,
      { title: `บทที่ ${courseLessons.length + 1}: บทเรียนใหม่` },
    ]);
  };

  const handleDeleteLesson = async (index) => {
    const title =
      editLessons[index]?.title ??
      dbLessons[index]?.title ??
      courseLessons[index]?.title ??
      `บทที่ ${index + 1}`;

    const result = await Swal.fire({
      icon: "warning",
      title: `ลบบทที่ ${index + 1}?`,
      text: `"${title}" รวมถึงลิงก์เรียนและแบบทดสอบของบทนี้จะถูกลบถาวร`,
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, ลบบทนี้",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    const renumber = (t, oldNo, newNo) =>
      typeof t === "string"
        ? t.replace(new RegExp(`^บทที่\\s*${oldNo}\\s*:`), `บทที่ ${newNo}:`)
        : t;

    const shift = (map) => {
      const next = {};
      Object.keys(map).forEach((key) => {
        const n = Number(key);
        if (n === 99) next[99] = map[key];
        else if (n < index) next[n] = map[key];
        else if (n > index)
          next[n - 1] = {
            ...map[key],
            title: renumber(map[key].title, n + 1, n),
          };
      });
      return next;
    };

    const newLessons = courseLessons
      .map((l, i) =>
        i > index ? { ...l, title: renumber(l.title, i + 1, i) } : l
      )
      .filter((_, i) => i !== index);
    const newDb = shift(dbLessons);
    const newEdit = shift(editLessons);

    try {
      const { error: courseErr } = await supabase
        .from("courses")
        .update({ lessons: newLessons })
        .eq("id", course.id);
      if (courseErr) throw courseErr;

      const rows = newLessons
        .map((_, i) =>
          newDb[i]
            ? {
                course_id: course.id,
                lesson_number: i,
                url: newDb[i].url || "",
                title: newDb[i].title || "",
                quiz_url: newDb[i].quiz_url || "",
              }
            : null
        )
        .filter(Boolean);

      if (rows.length > 0) {
        const { error: upsertErr } = await supabase
          .from("course_links")
          .upsert(rows, { onConflict: "course_id,lesson_number" });
        if (upsertErr) throw upsertErr;
      }

      const { error: delErr } = await supabase
        .from("course_links")
        .delete()
        .eq("course_id", course.id)
        .gte("lesson_number", newLessons.length)
        .lt("lesson_number", 99);
      if (delErr) throw delErr;

      setCourseLessons(newLessons);
      setDbLessons(newDb);
      setEditLessons(newEdit);
      setCourse((prev) => ({ ...prev, lessons: newLessons }));

      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "ลบบทเรียนแล้ว",
        showConfirmButton: false,
        timer: 1500,
      });
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  // แก้ไขเฉพาะบทนี้ทันที (ปุ่มเล็กบนการ์ดบทเรียน) ไม่ต้องเลื่อนขึ้นไปกดโหมดแก้ไขด้านบน
  const openLessonEdit = (index) => {
    setEditingLesson(index);
    setTimeout(() => {
      document.getElementById(`lesson-card-${index}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  };

  // ปิดโดยไม่บันทึก: คืนค่าที่พิมพ์ค้างไว้ให้เป็นค่าที่บันทึกในฐานข้อมูล
  const closeLessonEdit = (index) => {
    setEditLessons((prev) => {
      const next = { ...prev };
      if (dbLessons[index]) next[index] = dbLessons[index];
      else delete next[index];
      return next;
    });
    setEditingLesson(null);
  };

  const handleCancelEdit = () => {
    setEditLessons(dbLessons);
    setEditContent(course.content || "");
    setEditObjectives(course.objectives || "");
    setEditCompetencies(course.competencies || "");
    setCourseLessons(course.lessons || DEFAULT_LESSONS);
    setIsEditing(false);
  };

  const handleSaveChanges = async () => {
    try {
      Swal.showLoading();

      const { error: courseUpdateErr } = await supabase
        .from("courses")
        .update({
          lessons: courseLessons,
          content: editContent,
          objectives: editObjectives,
          competencies: editCompetencies,
        })
        .eq("id", course.id);

      if (courseUpdateErr) throw courseUpdateErr;

      const upsertData = courseLessons.map((lesson, index) => ({
        course_id: course.id,
        lesson_number: index,
        url: editLessons[index]?.url ?? dbLessons[index]?.url ?? "",
        title:
          editLessons[index]?.title ??
          dbLessons[index]?.title ??
          lesson.title,
        quiz_url:
          editLessons[index]?.quiz_url ?? dbLessons[index]?.quiz_url ?? "",
      }));

      upsertData.push({
        course_id: course.id,
        lesson_number: 99,
        url: editLessons[99]?.url ?? dbLessons[99]?.url ?? "",
        title:
          editLessons[99]?.title ??
          dbLessons[99]?.title ??
          "ติดต่อสอบถามคุณครู",
        quiz_url: "",
      });

      const { error: linksErr } = await supabase
        .from("course_links")
        .upsert(upsertData, { onConflict: "course_id,lesson_number" });

      if (linksErr) throw linksErr;

      setCourse({
        ...course,
        lessons: courseLessons,
        content: editContent,
        objectives: editObjectives,
        competencies: editCompetencies,
      });

      setIsEditing(false);
      Swal.fire({
        icon: "success",
        title: "บันทึกข้อมูลสำเร็จ!",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  // ✏️ เพิ่ม/แก้ไข/ลบลิงก์ของบทเรียนได้ทันทีจากการ์ดบทเรียน (ไม่ต้องเลื่อนขึ้นไปกดโหมดแก้ไขด้านบน)
  // field: "url" = ลิงก์เข้าเรียน, "quiz_url" = ลิงก์แบบทดสอบท้ายบท
  const handleQuickEditLink = async (index, field) => {
    const lesson = courseLessons[index];
    const isQuiz = field === "quiz_url";
    const lessonTitle =
      editLessons[index]?.title ?? dbLessons[index]?.title ?? lesson.title;
    const current = editLessons[index]?.[field] ?? dbLessons[index]?.[field] ?? "";

    const result = await Swal.fire({
      title: isQuiz ? "ลิงก์แบบทดสอบท้ายบท" : "ลิงก์เข้าเรียน",
      text: lessonTitle,
      input: "text",
      inputValue: current,
      inputPlaceholder: isQuiz
        ? "วางลิงก์ Google Forms / Quizizz ..."
        : "วางลิงก์ Zoom / Google Meet / วิดีโอ ...",
      showCancelButton: true,
      showDenyButton: !!current,
      confirmButtonText: "บันทึก",
      denyButtonText: "ลบลิงก์",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: isQuiz ? "#16a34a" : "#2563eb",
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return "กรุณาวางลิงก์ หรือกด \"ลบลิงก์\" เพื่อเอาลิงก์ออก";
        }
        return normalizeLinkUrl(value)
          ? undefined
          : "ลิงก์ไม่ถูกต้อง (ต้องเป็นลิงก์เว็บ เช่น https://...)";
      },
    });

    if (!result.isConfirmed && !result.isDenied) return;
    const nextValue = result.isDenied ? "" : normalizeLinkUrl(result.value);

    const row = {
      course_id: course.id,
      lesson_number: index,
      url: field === "url" ? nextValue : editLessons[index]?.url ?? dbLessons[index]?.url ?? "",
      title: lessonTitle,
      quiz_url:
        field === "quiz_url"
          ? nextValue
          : editLessons[index]?.quiz_url ?? dbLessons[index]?.quiz_url ?? "",
    };

    try {
      const { error } = await supabase
        .from("course_links")
        .upsert([row], { onConflict: "course_id,lesson_number" });
      if (error) throw error;

      const saved = { url: row.url, title: row.title, quiz_url: row.quiz_url };
      setDbLessons((prev) => ({ ...prev, [index]: saved }));
      setEditLessons((prev) => ({ ...prev, [index]: { ...prev[index], ...saved } }));

      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: result.isDenied ? "ลบลิงก์แล้ว" : "บันทึกลิงก์แล้ว",
        showConfirmButton: false,
        timer: 1500,
      });
    } catch (err) {
      Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    }
  };

  const renderBigLink = ({
    url,
    canAccess,
    color,
    icon,
    label,
    hint,
    emptyLabel,
    emptyHint,
    emptyTitle,
    emptyText,
    onEdit, // มีเฉพาะครูของวิชานี้: ปุ่มเพิ่ม/แก้ไขลิงก์ใต้กล่อง
    editLabel,
  }) => {
    const hasUrl = !!url;
    return (
      <div
        style={{
          flex: "1 1 260px",
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
      <a
        className={hasUrl ? "cd-big-link" : undefined}
        href={canAccess && hasUrl ? url : "#"}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => {
          if (!canAccess) {
            e.preventDefault();
            handleRegister();
          } else if (!hasUrl) {
            e.preventDefault();
            Swal.fire(emptyTitle, emptyText, "info");
          }
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "16px 18px",
          borderRadius: 16,
          textDecoration: "none",
          boxSizing: "border-box",
          background: hasUrl ? color : "#f1f5f9",
          color: hasUrl ? "#fff" : "#94a3b8",
          border: hasUrl ? `2px solid ${color}` : "2px dashed #cbd5e1",
          boxShadow: hasUrl ? "0 6px 16px rgba(0,0,0,0.12)" : "none",
          cursor: hasUrl || !canAccess ? "pointer" : "not-allowed",
        }}
      >
        <span
          style={{
            width: 46,
            height: 46,
            flexShrink: 0,
            borderRadius: "50%",
            background: hasUrl ? "rgba(255,255,255,0.22)" : "#e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 22,
          }}
        >
          {hasUrl ? icon : "🚫"}
        </span>
        <span
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            minWidth: 0,
          }}
        >
          <span style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>
            {hasUrl ? label : emptyLabel}
          </span>
          <span
            style={{
              fontSize: 13,
              fontWeight: 500,
              opacity: hasUrl ? 0.92 : 1,
            }}
          >
            {!canAccess
              ? "🔒 ลงทะเบียนเรียนก่อนจึงจะเข้าได้"
              : hasUrl
              ? hint
              : emptyHint}
          </span>
        </span>
        {hasUrl && (
          <span
            style={{
              marginLeft: "auto",
              fontSize: 26,
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            ›
          </span>
        )}
      </a>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          style={{
            alignSelf: "flex-end",
            padding: "5px 14px",
            borderRadius: 999,
            border: `1.5px solid ${color}`,
            background: "#fff",
            color,
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {editLabel}
        </button>
      )}
      </div>
    );
  };

  const miniLabel = {
    fontSize: 12,
    fontWeight: 600,
    color: "#475569",
    display: "block",
    marginBottom: 4,
  };

  return (
    <div
      style={{
        background: "#f8fafc",
        minHeight: "100vh",
        fontFamily: "'Sarabun', sans-serif",
      }}
    >
      <style>{`
        .cd-big-link { transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease; }
        .cd-big-link:hover { transform: translateY(-2px); filter: brightness(1.06); box-shadow: 0 10px 22px rgba(0,0,0,0.18) !important; }
        .cd-big-link:active { transform: translateY(0); }
      `}</style>

      <nav
        style={{
          background: "#fff",
          padding: isMobile ? "12px 16px" : "15px 30px",
          borderBottom: "1px solid #e2e8f0",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Link
          to="/courses"
          style={{
            color: "#2563eb",
            textDecoration: "none",
            fontSize: 14,
            fontWeight: "600",
            padding: "6px 12px",
            borderRadius: "8px",
            background: "#f1f5f9",
          }}
        >
          ← ย้อนกลับ
        </Link>
        <span>/</span>
        <span style={{ color: "#1e293b", fontWeight: 600, fontSize: 13 }}>
          {course.subject}
        </span>
      </nav>

      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: isMobile ? "16px" : "30px 20px",
        }}
      >
        <header style={{ marginBottom: 24 }}>
          <h1
            style={{
              fontSize: isMobile ? 22 : 32,
              fontWeight: 800,
              color: "#1e293b",
              marginBottom: 8,
            }}
          >
            {course.subject}
          </h1>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <span
              style={{
                background: `${courseColor}15`,
                color: courseColor,
                padding: "4px 12px",
                borderRadius: 20,
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              {course.category?.toUpperCase()}
            </span>
            <span style={{ color: "#94a3b8", fontSize: 13 }}>
              • สอนโดย {teacherNames}
            </span>
          </div>
        </header>

        {/* ── เช็คชื่อเข้าเรียน: นักเรียนที่ลงทะเบียนแล้ว / ครูทุกคน ── */}
        {isLoggedIn && userRole === "student" && isRegistered && (
          <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 20, padding: "14px 16px", marginBottom: 20, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700, color: "#166534", fontSize: 15 }}>✅ เช็คชื่อเข้าเรียน</div>
              <div style={{ fontSize: 12, color: "#15803d", marginTop: 2 }}>เมื่อครูเปิดเช็คชื่อ กดปุ่มนี้เพื่อยืนยันเข้าเรียน</div>
            </div>
            <button
              onClick={() => window.open(`/check-in/${encodeURIComponent(course.id)}`, "_blank")}
              style={{ minHeight: 48, padding: "0 24px", borderRadius: 14, border: "none", background: "linear-gradient(135deg,#16a34a,#15803d)", color: "#fff", fontSize: 15, fontWeight: 800, cursor: "pointer", width: isMobile ? "100%" : "auto" }}
            >
              เช็คชื่อ
            </button>
          </div>
        )}
        {isLoggedIn && userRole === "teacher" && (
          <div style={{ background: "#eff6ff", border: "1px solid #93c5fd", borderRadius: 20, padding: "14px 16px", marginBottom: 20, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700, color: "#1e3a8a", fontSize: 15 }}>📋 เช็คชื่อนักเรียน</div>
              <div style={{ fontSize: 12, color: "#1d4ed8", marginTop: 2 }}>เปิดเช็คชื่อ/ดูสมุดเช็คชื่อของวิชานี้ เลือกห้องได้หลายห้อง</div>
            </div>
            <button
              onClick={() => window.open(`/attendance?course=${encodeURIComponent(course.id)}`, "_blank")}
              style={{ minHeight: 48, padding: "0 24px", borderRadius: 14, border: "none", background: "linear-gradient(135deg,#2563eb,#1d4ed8)", color: "#fff", fontSize: 15, fontWeight: 800, cursor: "pointer", width: isMobile ? "100%" : "auto" }}
            >
              เปิดหน้าเช็คชื่อ
            </button>
          </div>
        )}

        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column-reverse" : "row",
            gap: 30,
            alignItems: "start",
          }}
        >
          <main style={{ flex: 1, width: "100%", minWidth: 0 }}>
            {userRole === "teacher" && isTeacherOfThisCourse && (
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1px dashed #22c55e",
                  borderRadius: 24,
                  padding: "20px",
                  marginBottom: 30,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <h3 style={{ margin: 0, color: "#166534", fontSize: 15 }}>
                    เมนูจัดการรายวิชาและบทเรียน 👋
                  </h3>
                  <p
                    style={{
                      margin: "4px 0 0",
                      color: "#15803d",
                      fontSize: 13,
                    }}
                  >
                    เพิ่ม/ลบบทเรียน, ใส่ลิงก์เข้าเรียน, ลิงก์ข้อสอบ
                    และแก้ไขคำอธิบาย จุดประสงค์ สมรรถนะรายวิชา
                  </p>
                </div>
                {!isEditing ? (
                  <button
                    onClick={() => setIsEditing(true)}
                    style={{
                      background: "#22c55e",
                      color: "#fff",
                      border: "none",
                      padding: "10px 20px",
                      borderRadius: 10,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    แก้ไขข้อมูล & บทเรียน
                  </button>
                ) : (
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      onClick={handleSaveChanges}
                      style={{
                        background: "#16a34a",
                        color: "#fff",
                        border: "none",
                        padding: "10px 16px",
                        borderRadius: 10,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      💾 บันทึกทั้งหมด
                    </button>
                    <button
                      onClick={handleCancelEdit}
                      style={{
                        background: "#64748b",
                        color: "#fff",
                        border: "none",
                        padding: "10px 16px",
                        borderRadius: 10,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      ยกเลิก
                    </button>
                  </div>
                )}
              </div>
            )}

            {isEditing && isTeacherOfThisCourse && (
              <div
                style={{
                  background: "#fff",
                  padding: "20px 30px",
                  borderRadius: 24,
                  border: "2px solid #22c55e",
                  marginBottom: 25,
                }}
              >
                <h3
                  style={{
                    margin: "0 0 16px 0",
                    color: "#166534",
                    fontSize: 16,
                  }}
                >
                  📇 ช่องทางการติดต่อคุณครูประจำวิชา
                </h3>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 12 }}
                >
                  <div>
                    <label
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#475569",
                        display: "block",
                        marginBottom: 6,
                      }}
                    >
                      ชื่อช่องทางติดต่อ:
                    </label>
                    <input
                      type="text"
                      value={editLessons[99]?.title ?? teacherContactTitle}
                      onChange={(e) =>
                        setEditLessons({
                          ...editLessons,
                          99: {
                            ...(editLessons[99] || {
                              url: teacherContactLink,
                            }),
                            title: e.target.value,
                          },
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: 10,
                        border: "1px solid #cbd5e1",
                        fontSize: 14,
                      }}
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#475569",
                        display: "block",
                        marginBottom: 6,
                      }}
                    >
                      ลิงก์ช่องทางติดต่อ:
                    </label>
                    <input
                      type="text"
                      value={editLessons[99]?.url ?? teacherContactLink}
                      onChange={(e) =>
                        setEditLessons({
                          ...editLessons,
                          99: {
                            ...(editLessons[99] || {
                              title: teacherContactTitle,
                            }),
                            url: e.target.value,
                          },
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: 10,
                        border: "1px solid #cbd5e1",
                        fontSize: 14,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            <section
              style={{
                background: "#fff",
                padding: "30px",
                borderRadius: 24,
                border: "1px solid #e2e8f0",
                marginBottom: 30,
              }}
            >
              {isEditing && isTeacherOfThisCourse ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 20,
                  }}
                >
                  {infoFields.map((f) => (
                    <div key={f.key}>
                      <label
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: "#1e293b",
                          display: "block",
                          marginBottom: 6,
                        }}
                      >
                        {f.icon} แก้ไข{f.title}:
                      </label>
                      <textarea
                        value={f.edit}
                        placeholder={f.placeholder}
                        onChange={(e) => f.setEdit(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "10px",
                          borderRadius: 8,
                          border: "1px solid #cbd5e1",
                          fontSize: 14,
                          minHeight: 80,
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 20,
                  }}
                >
                  {infoFields.map((f) => (
                    <div key={f.key}>
                      <h2
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                          color: "#1e293b",
                          margin: "0 0 6px",
                        }}
                      >
                        {f.icon} {f.title}
                      </h2>
                      <p
                        style={{
                          color: "#475569",
                          lineHeight: 1.6,
                          fontSize: 14,
                          margin: 0,
                          whiteSpace: "pre-line",
                        }}
                      >
                        {f.value || f.empty}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section
              style={{
                background: "#fff",
                padding: "30px",
                borderRadius: 24,
                border: "1px solid #e2e8f0",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 20,
                }}
              >
                <h2
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    color: "#1e293b",
                    margin: 0,
                  }}
                >
                  📚 หัวข้อบทเรียนและแบบทดสอบท้ายบท
                </h2>
                {isEditing && isTeacherOfThisCourse && (
                  <button
                    onClick={handleAddLesson}
                    disabled={courseLessons.length >= MAX_LESSONS}
                    style={{
                      background:
                        courseLessons.length >= MAX_LESSONS
                          ? "#cbd5e1"
                          : "#2563eb",
                      color: "#fff",
                      border: "none",
                      padding: "8px 16px",
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor:
                        courseLessons.length >= MAX_LESSONS
                          ? "not-allowed"
                          : "pointer",
                    }}
                  >
                    {courseLessons.length >= MAX_LESSONS
                      ? `ครบ ${MAX_LESSONS} บทแล้ว`
                      : `➕ เพิ่มบทเรียนใหม่ (${courseLessons.length}/${MAX_LESSONS})`}
                  </button>
                )}
              </div>

              <div
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                {courseLessons.length === 0 && (
                  <p
                    style={{
                      textAlign: "center",
                      color: "#94a3b8",
                      fontSize: 14,
                      padding: "20px 0",
                      margin: 0,
                    }}
                  >
                    ยังไม่มีบทเรียนในรายวิชานี้
                  </p>
                )}
                {courseLessons.map((lesson, index) => {
                  const activeTitle =
                    editLessons[index]?.title ??
                    dbLessons[index]?.title ??
                    lesson.title;
                  const activeLink =
                    editLessons[index]?.url ?? dbLessons[index]?.url ?? "";
                  const activeQuiz =
                    editLessons[index]?.quiz_url ??
                    dbLessons[index]?.quiz_url ??
                    "";
                  const canAccess = isRegistered || userRole === "teacher";
                  const showForm = isTeacherOfThisCourse && (isEditing || editingLesson === index);
                  const inputStyle = {
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    fontSize: 14,
                  };

                  return (
                    <div
                      key={index}
                      id={`lesson-card-${index}`}
                      style={{
                        scrollMarginTop: 80,
                        padding: 18,
                        background: "#f8fafc",
                        borderRadius: 16,
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 12,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: courseColor,
                            background: `${courseColor}15`,
                            padding: "3px 12px",
                            borderRadius: 20,
                          }}
                        >
                          บทที่ {index + 1}
                        </span>
                        {isEditing && isTeacherOfThisCourse && (
                          <button
                            onClick={() => handleDeleteLesson(index)}
                            style={{
                              background: "#fee2e2",
                              color: "#dc2626",
                              border: "none",
                              padding: "2px 8px",
                              borderRadius: 6,
                              fontSize: 11,
                              cursor: "pointer",
                            }}
                          >
                            🗑️ ลบบทนี้
                          </button>
                        )}
                        {isTeacherOfThisCourse && !isEditing && (
                          <button
                            onClick={() =>
                              editingLesson === index
                                ? closeLessonEdit(index)
                                : openLessonEdit(index)
                            }
                            title={editingLesson === index ? "ปิดโดยไม่บันทึก" : "แก้ไขบทนี้"}
                            style={{
                              background: editingLesson === index ? "#f1f5f9" : "#fff",
                              color: editingLesson === index ? "#64748b" : courseColor,
                              border: `1px solid ${editingLesson === index ? "#cbd5e1" : courseColor}`,
                              padding: "3px 12px",
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {editingLesson === index ? "✕ ปิด" : "✏️ แก้ไข"}
                          </button>
                        )}
                      </div>

                      {showForm ? (
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 12,
                          }}
                        >
                          <div>
                            <label style={miniLabel}>ชื่อหัวข้อบทเรียน</label>
                            <input
                              type="text"
                              value={activeTitle}
                              placeholder="ชื่อหัวข้อบทเรียน..."
                              onChange={(e) =>
                                setEditLessons({
                                  ...editLessons,
                                  [index]: {
                                    ...editLessons[index],
                                    title: e.target.value,
                                  },
                                })
                              }
                              style={inputStyle}
                            />
                          </div>
                          <div>
                            <label style={miniLabel}>
                              🔗 ลิงก์เข้าเรียน (Zoom / Meet / Video)
                            </label>
                            <input
                              type="text"
                              value={activeLink}
                              placeholder="วางลิงก์ห้องเรียน..."
                              onChange={(e) =>
                                setEditLessons({
                                  ...editLessons,
                                  [index]: {
                                    ...editLessons[index],
                                    url: e.target.value,
                                  },
                                })
                              }
                              style={inputStyle}
                            />
                          </div>
                          <div>
                            <label style={miniLabel}>
                              📝 ลิงก์แบบทดสอบท้ายบท (Google Forms / Quizizz)
                            </label>
                            <input
                              type="text"
                              value={activeQuiz}
                              placeholder="วางลิงก์แบบทดสอบ..."
                              onChange={(e) =>
                                setEditLessons({
                                  ...editLessons,
                                  [index]: {
                                    ...editLessons[index],
                                    quiz_url: e.target.value,
                                  },
                                })
                              }
                              style={{
                                ...inputStyle,
                                border: "1px solid #bbf7d0",
                                background: "#f0fdf4",
                              }}
                            />
                          </div>
                          <button
                            onClick={() => handleSaveLesson(index)}
                            disabled={savingLesson === index}
                            style={{
                              width: "100%",
                              padding: "12px",
                              borderRadius: 12,
                              border: "none",
                              background: "#16a34a",
                              color: "#fff",
                              fontSize: 15,
                              fontWeight: 700,
                              cursor:
                                savingLesson === index ? "wait" : "pointer",
                              opacity: savingLesson === index ? 0.7 : 1,
                            }}
                          >
                            {savingLesson === index
                              ? "⏳ กำลังบันทึก..."
                              : `💾 บันทึกบทที่ ${index + 1}`}
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div
                            style={{
                              fontSize: 17,
                              fontWeight: 700,
                              color: "#1e293b",
                              marginBottom: 14,
                              lineHeight: 1.4,
                            }}
                          >
                            {activeTitle}
                          </div>
                          <div
                            style={{
                              display: "flex",
                              gap: 12,
                              flexWrap: "wrap",
                            }}
                          >
                            {renderBigLink({
                              url: activeLink,
                              canAccess,
                              color: "#2563eb",
                              icon: "▶",
                              label: "เข้าเรียนบทนี้",
                              hint: "กดที่นี่เพื่อเปิดห้องเรียน / วิดีโอ",
                              emptyLabel: "ยังไม่มีลิงก์เรียน",
                              emptyHint: "คุณครูยังไม่ได้เพิ่มลิงก์ของบทนี้",
                              emptyTitle: "ไม่พบลิงก์",
                              emptyText: "บทนี้ยังไม่มีลิงก์เข้าเรียน",
                              onEdit: isTeacherOfThisCourse
                                ? () => handleQuickEditLink(index, "url")
                                : null,
                              editLabel: activeLink
                                ? "✏️ แก้ไขลิงก์เรียน"
                                : "➕ เพิ่มลิงก์เรียน",
                            })}
                            {renderBigLink({
                              url: activeQuiz,
                              canAccess,
                              color: "#16a34a",
                              icon: "📝",
                              label: "ทำแบบทดสอบท้ายบท",
                              hint: "กดที่นี่เพื่อเปิดแบบทดสอบ",
                              emptyLabel: "ยังไม่มีแบบทดสอบ",
                              emptyHint:
                                "คุณครูยังไม่ได้เพิ่มแบบทดสอบของบทนี้",
                              emptyTitle: "ไม่พบข้อสอบ",
                              emptyText:
                                "บทนี้ยังไม่มีลิงก์แบบทดสอบท้ายบท",
                              onEdit: isTeacherOfThisCourse
                                ? () => handleQuickEditLink(index, "quiz_url")
                                : null,
                              editLabel: activeQuiz
                                ? "✏️ แก้ไขแบบทดสอบ"
                                : "➕ เพิ่มแบบทดสอบ",
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {isEditing && isTeacherOfThisCourse && (
              <div
                style={{
                  position: "sticky",
                  bottom: 16,
                  zIndex: 20,
                  marginTop: 20,
                  background: "#fff",
                  border: "2px solid #22c55e",
                  borderRadius: 16,
                  padding: "12px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.14)",
                }}
              >
                <span
                  style={{ fontSize: 13, color: "#166534", fontWeight: 600 }}
                >
                  ✏️ กำลังแก้ไขรายวิชา
                </span>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    onClick={handleSaveChanges}
                    style={{
                      background: "#16a34a",
                      color: "#fff",
                      border: "none",
                      padding: "10px 18px",
                      borderRadius: 10,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    💾 บันทึกทั้งหมด
                  </button>
                  <button
                    onClick={handleCancelEdit}
                    style={{
                      background: "#64748b",
                      color: "#fff",
                      border: "none",
                      padding: "10px 16px",
                      borderRadius: 10,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            )}
          </main>

          <aside
            style={{
              width: isMobile ? "100%" : "350px",
              position: "sticky",
              top: 100,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                background: "#fff",
                borderRadius: 24,
                border: "1px solid #e2e8f0",
                padding: "30px",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                width: "100%",
              }}
            >
              {sidebarTeachers.map((t) => {
                const hasPhoto = !!t.avatarUrl;
                const many = sidebarTeachers.length > 1;
                return (
                  <div
                    key={t.username || "course-teacher"}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      marginBottom: many ? 16 : 0,
                    }}
                  >
                    <img
                      src={t.avatarUrl || DEFAULT_AVATAR}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = DEFAULT_AVATAR;
                      }}
                      onClick={() => {
                        if (!hasPhoto) return;
                        Swal.fire({
                          imageUrl: t.avatarUrl,
                          imageAlt: "Teacher Profile",
                          showCloseButton: true,
                          showConfirmButton: false,
                          background: "#fff",
                        });
                      }}
                      style={{
                        width: many ? 96 : 120,
                        height: many ? 124 : 155,
                        borderRadius: 12,
                        objectFit: "cover",
                        marginBottom: 12,
                        cursor: hasPhoto ? "pointer" : "default",
                        border: "1px solid #e2e8f0",
                        boxShadow: "0 10px 20px rgba(0,0,0,0.05)",
                        display: "block",
                      }}
                      title={hasPhoto ? "คลิกเพื่อดูรูปขนาดใหญ่" : undefined}
                      alt={t.name}
                    />
                    <h3
                      style={{
                        fontSize: 17,
                        fontWeight: 700,
                        color: "#1e293b",
                        margin: "0 0 4px",
                      }}
                    >
                      {t.name}
                    </h3>
                  </div>
                );
              })}
              <p
                style={{
                  color: courseColor,
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 16,
                }}
              >
                อาจารย์ประจำวิชา
              </p>

              <button
                onClick={handleContactTeacher}
                style={{
                  width: "100%",
                  padding: "14px",
                  borderRadius: 14,
                  background: teacherContactLink ? courseColor : "#cbd5e1",
                  color: "#fff",
                  border: "none",
                  fontWeight: 700,
                  cursor: teacherContactLink ? "pointer" : "not-allowed",
                }}
              >
                {teacherContactLink
                  ? `📞 ${teacherContactTitle}`
                  : "🚫 ยังไม่มีช่องทางติดต่อ"}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}