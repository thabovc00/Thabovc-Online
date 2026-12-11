import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { resolveMajorCategory, getStoredMajor, SHARED_CATEGORIES } from "./data/majors";
import { categories, levels } from "./data/courses";
import Navbar from "./components/Navbar";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";
import { openEditCourseDialog } from "./courseEditDialog";
import OnlineNow from "./OnlineNow";

const PROFILE_PATH = "/profile";
const ITEMS_PER_PAGE = 6;

export default function CoursesPage() {
  const navigate = useNavigate();

  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const userLevel = localStorage.getItem("userLevel") || "";
  const username = localStorage.getItem("userName") || "";
  const userRole = localStorage.getItem("userRole") || "student";

  const isStudent = isLoggedIn && userRole !== "teacher";
  const userCategory = isStudent ? resolveMajorCategory(getStoredMajor()) : "";

  const [activeCategory, setActiveCategory] = useState("all");
  const [activeLevel, setActiveLevel] = useState(isStudent ? userLevel : "all");
  const [search, setSearch] = useState("");

  const [currentPage, setCurrentPage] = useState(1);

  const [courses, setCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(true);

  const [registeredCourses, setRegisteredCourses] = useState([]);
  const [teacherCourses, setTeacherCourses] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      setLoadingCourses(true);

      try {
        // ดึงเฉพาะคอลัมน์ที่ใช้ในหน้ารายวิชา (ไม่ดึง content/objectives ฯลฯ)
        const coursesQuery = supabase
          .from("courses")
         .select(
  "id, subject, subject_code, teacher, level, category, target_majors, color, image, image_position, description"
);

        const accessQuery =
          !isLoggedIn || !username
            ? Promise.resolve({ data: [], error: null })
            : userRole === "teacher"
              ? supabase
                  .from("course_teachers")
                  .select("course_id")
                  .eq("username", username)
              : supabase
                  .from("enrollments")
                  .select("course_id")
                  .eq("username", username);

        const [coursesResult, accessResult] = await Promise.all([
          coursesQuery,
          accessQuery,
        ]);

        if (coursesResult.error) throw coursesResult.error;
        if (accessResult.error) throw accessResult.error;
        if (cancelled) return;

        setCourses(coursesResult.data || []);

        const courseIds = (accessResult.data || []).map(
          (item) => item.course_id
        );

        if (isLoggedIn && username) {
          if (userRole === "teacher") {
            setTeacherCourses(courseIds);
          } else {
            setRegisteredCourses(courseIds);
            localStorage.setItem(
              "registeredCourses",
              JSON.stringify(courseIds)
            );
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Error fetching data from Supabase:", err.message);
        }
      } finally {
        if (!cancelled) setLoadingCourses(false);
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, username, userRole]);

  const handleQuickRegister = async (e, course) => {
    e.stopPropagation();

    if (!isLoggedIn) {
      Swal.fire(
        "กรุณาเข้าสู่ระบบ",
        "โปรดเข้าสู่ระบบก่อนทำการลงทะเบียนเรียนครับ",
        "warning"
      );
      return;
    }

    Swal.fire({
      icon: "question",
      title: '<span style="font-size: 24px;">ยืนยันการลงทะเบียนเรียน?</span>',
      html: `คุณต้องการลงทะเบียนเรียนในรายวิชา<br><b>${course.subject}</b> ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonColor: "#10b981",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ยืนยันลงทะเบียน",
      cancelButtonText: "ยกเลิก",
    }).then(async (result) => {
      if (!result.isConfirmed) return;

      setIsSubmitting(course.id);
      try {
        const { error } = await supabase.from("enrollments").insert([
          {
            username: username,
            course_id: course.id,
            full_name:
              (localStorage.getItem("userFirstName") || "") +
              " " +
              (localStorage.getItem("userLastName") || ""),
          },
        ]);

        if (error) throw error;

        const updatedReg = [...registeredCourses, course.id];
        setRegisteredCourses(updatedReg);
        localStorage.setItem("registeredCourses", JSON.stringify(updatedReg));

        const done = await Swal.fire({
          icon: "success",
          title: "ลงทะเบียนสำเร็จ!",
          text: "ต้องการไปหน้าจัดการเรียนเลยหรือไม่?",
          showCancelButton: true,
          confirmButtonText: "ไปหน้าจัดการเรียน",
          cancelButtonText: "ตกลง",
          confirmButtonColor: "#64748b", // ไปหน้าจัดการเรียน = เทา
          cancelButtonColor: "#10b981", // ตกลง = เขียว
          reverseButtons: true, // ตกลงอยู่ซ้าย
        });
        // กด "ตกลง" หรือปิดป๊อปอัป = อยู่หน้านี้ต่อ, กด "ไปหน้าจัดการเรียน" ค่อยเปลี่ยนหน้า
        if (done.isConfirmed) navigate(PROFILE_PATH);
      } catch (err) {
        Swal.fire(
          "เกิดข้อผิดพลาด",
          `ไม่สามารถลงทะเบียนได้: ${err.message}`,
          "error"
        );
      } finally {
        setIsSubmitting(null);
      }
    });
  };

  const handleTeacherRegister = async (e, course) => {
    e.stopPropagation();

    Swal.fire({
      icon: "question",
      title: '<span style="font-size: 24px;">ยืนยันการลงทะเบียนเรียน?</span>',
      html: `คุณต้องการลงทะเบียนเรียนในรายวิชา<br><b>${course.subject}</b> ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonColor: "#10b981",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ยืนยันลงทะเบียน",
      cancelButtonText: "ยกเลิก",
    }).then(async (result) => {
      if (!result.isConfirmed) return;

      setIsSubmitting(course.id);
      try {
        const { error } = await supabase.from("course_teachers").insert([
          {
            username: username,
            course_id: course.id,
            teacher_name:
              (localStorage.getItem("userFirstName") || "") +
              " " +
              (localStorage.getItem("userLastName") || ""),
          },
        ]);

        if (error) throw error;

        setTeacherCourses([...teacherCourses, course.id]);

        Swal.fire({
          icon: "success",
          title: "ลงทะเบียนสอนสำเร็จ!",
          text: "คุณได้รับสิทธิ์ในการจัดการห้องเรียนวิชานี้แล้ว",
          timer: 2000,
          showConfirmButton: false,
        });
      } catch (err) {
        Swal.fire(
          "เกิดข้อผิดพลาด",
          `ไม่สามารถลงทะเบียนสอนได้: ${err.message}`,
          "error"
        );
      } finally {
        setIsSubmitting(null);
      }
    });
  };

  const allowedCourses = useMemo(() => {
    return courses.filter((c) => {
      if (!isStudent) return true;

      const cLevel = c.level;
      const matchLevel =
        !cLevel ||
        cLevel === "all" ||
        cLevel === userLevel ||
        (Array.isArray(cLevel) && cLevel.includes(userLevel));

      if (!matchLevel) return false;
      if (!userCategory) return true;

      const targets = (c.target_majors || [])
        .map(resolveMajorCategory)
        .filter(Boolean);

      if (targets.length > 0) return targets.includes(userCategory);

      return (
        SHARED_CATEGORIES.includes(c.category) ||
        c.category === userCategory
      );
    });
  }, [courses, isStudent, userLevel, userCategory]);

  const visibleCategories = useMemo(() => {
    if (!isStudent) return categories;

    const availableCategories = new Set(
      allowedCourses.map((course) => course.category)
    );

    return categories.filter(
      (cat) => cat.id === "all" || availableCategories.has(cat.id)
    );
  }, [isStudent, allowedCourses]);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return allowedCourses.filter((c) => {
      const matchCat =
        activeCategory === "all" || c.category === activeCategory;

      const cLevel = c.level;
      const matchLevelFilter =
        activeLevel === "all" ||
        cLevel === activeLevel ||
        (Array.isArray(cLevel) && cLevel.includes(activeLevel));

      const matchSearch =
        !keyword ||
        (c.subject || "").toLowerCase().includes(keyword) ||
        (c.teacher || "").toLowerCase().includes(keyword) ||
        (c.subject_code || c.id || "").toLowerCase().includes(keyword);

      return matchCat && matchLevelFilter && matchSearch;
    });
  }, [allowedCourses, activeCategory, activeLevel, search]);

  const handleEditCourse = async (e, course) => {
    e.stopPropagation();
    const updated = await openEditCourseDialog(course.id);
    if (!updated) return;

    if (updated.deleted) {
      setCourses((prev) => prev.filter((c) => c.id !== course.id));
      setTeacherCourses((prev) => prev.filter((id) => id !== course.id));
      return;
    }

    setCourses((prev) =>
      prev.map((c) => (c.id === course.id ? { ...c, ...updated } : c))
    );
  };

  const handleCourseAction = (courseId) => {
    navigate(`/course/${courseId}`);
  };

  const goToPage = (page) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const indexOfFirstItem = (safePage - 1) * ITEMS_PER_PAGE;
  const currentItems = filtered.slice(
    indexOfFirstItem,
    indexOfFirstItem + ITEMS_PER_PAGE
  );

  // สร้างรายการหมายเลขหน้า (แสดง 1 ... รอบปัจจุบัน ... ท้าย)
  const pageNumbers = (() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set([1, totalPages, safePage, safePage - 1, safePage + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
    const result = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) result.push("…");
      result.push(sorted[i]);
    }
    return result;
  })();

  return (
    <>
      <Navbar />

      {/* ── Hero ── */}
      <div
        className="lh-hero"
        style={{
          background:
            "linear-gradient(135deg,#1e3a8a 0%,#2563eb 55%,#7c3aed 100%)",
          padding: "50px 16px",
          textAlign: "center",
          color: "#fff",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -50,
            right: -50,
            width: 220,
            height: 220,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.05)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -70,
            left: -30,
            width: 260,
            height: 260,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.04)",
          }}
        />

        {/* ผู้ใช้ที่กำลังออนไลน์ตอนนี้ */}
        <OnlineNow variant="dark" />

        <div
          style={{
            position: "relative",
            zIndex: 2,
            maxWidth: 800,
            margin: "0 auto",
          }}
        >
          <p
            style={{
              fontSize: 10,
              letterSpacing: 2,
              opacity: 0.8,
              marginBottom: 8,
              textTransform: "uppercase",
            }}
          >
            Online Learning Center
          </p>
          <h1
            style={{
              fontSize: "clamp(22px, 4.5vw, 34px)",
              fontWeight: 700,
              lineHeight: 1.3,
              marginBottom: 12,
            }}
          >
            เรียนรู้ทุกวิชา{" "}
            <span style={{ color: "#bfdbfe" }}>กับครูอาจารย์</span>
          </h1>
          <p
            style={{
              fontSize: "clamp(12px, 1.8vw, 14px)",
              opacity: 0.9,
              marginBottom: 20,
            }}
          >
            เลือกเรียนได้ตามความสนใจ เรียนได้ทุกที่ ทุกเวลา
          </p>

          <div
            style={{ maxWidth: 500, margin: "0 auto", position: "relative" }}
          >
            <input
              type="text"
              placeholder="ค้นหาชื่อวิชา, รหัสวิชา หรือชื่อผู้สอน..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                width: "100%",
                padding: "12px 16px",
                paddingLeft: "42px",
                borderRadius: "12px",
                border: "none",
                fontSize: "14px",
                outline: "none",
                color: "#1e293b",
                boxShadow: "0 4px 10px rgba(0,0,0,0.1)",
              }}
            />
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 16,
                opacity: 0.5,
              }}
            >
              🔍
            </span>
            {search && (
              <button
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                style={{
                  position: "absolute",
                  right: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "#e2e8f0",
                  border: "none",
                  borderRadius: "50%",
                  width: 20,
                  height: 20,
                  cursor: "pointer",
                  color: "#64748b",
                  fontSize: 10,
                  fontWeight: "bold",
                }}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .lh-layout { display: flex; gap: 28px; padding: 32px; align-items: flex-start; max-width: 1400px; margin: 0 auto; box-sizing: border-box; width: 100%; }
        .lh-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; width: 100%; }
        .lh-cat-btn { display: flex; width: 100%; padding: 12px 20px; border: none; background: none; cursor: pointer; align-items: center; gap: 12px; transition: 0.2s; font-family: inherit; border-radius: 12px; color: #475569; }
        .lh-cat-btn:hover { background: #f8fafc; }
        .lh-cat-btn.active { background: #eff6ff; color: #2563eb; font-weight: 600; }
        .lh-card { background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; display: flex; flex-direction: column; transition: 0.3s; cursor: pointer; height: 100%; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.02); }
        .lh-card:hover { transform: translateY(-5px); box-shadow: 0 12px 25px rgba(0,0,0,0.08); }
        .lh-card-image { transition: transform 0.25s ease; }
        .lh-card:hover .lh-card-image { transform: scale(1.04); }
        .lh-course-action { transition: background 0.2s ease, color 0.2s ease; }
        .lh-card:hover .lh-course-action { background: var(--course-color) !important; color: #fff !important; }
        .lh-level-container { display: flex; gap: 8px; margin-bottom: 20px; width: 100%; position: relative; }
        .lh-scroll-hint { display: none; }
        .lh-scroll-wrapper { width: 100%; position: relative; }
        .lh-edit-btn { position: absolute; top: 12px; right: 10px; z-index: 3; padding: 3px 9px; border-radius: 8px; border: 1px solid #fed7aa; background: #fff7ed; color: #c2410c; font-size: 11px; font-weight: 700; font-family: inherit; cursor: pointer; line-height: 1.5; box-shadow: 0 1px 4px rgba(0,0,0,0.08); transition: background 0.2s ease, color 0.2s ease; }
        .lh-edit-btn:hover { background: #c2410c; color: #fff; }
        @media (max-width: 1024px) { .lh-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 768px) {
          .lh-layout { flex-direction: column !important; padding: 16px !important; gap: 16px !important; }
          .lh-sidebar { width: 100% !important; position: static !important; order: -1 !important; padding: 0 !important; background: transparent !important; border: none !important; box-shadow: none !important; margin-bottom: 0px; }
          .lh-grid { grid-template-columns: 1fr !important; gap: 16px; }
          .lh-scroll-hint { display: flex !important; align-items: center; justify-content: center; gap: 4px; font-size: 11px; color: #3b82f6; background: #eff6ff; padding: 5px 12px; border-radius: 6px; margin-bottom: 8px; font-weight: 600; }
          .lh-scroll-wrapper { position: relative; width: 100%; }
          .lh-sidebar-inner { display: flex !important; flex-direction: row !important; overflow-x: auto !important; white-space: nowrap !important; gap: 8px !important; padding: 4px 24px 4px 2px !important; width: 100%; box-sizing: border-box; }
          .lh-sidebar-inner::-webkit-scrollbar { display: none; }
          .lh-cat-btn { width: auto !important; padding: 8px 14px !important; border: 1px solid #e2e8f0 !important; background: #fff !important; border-radius: 100px !important; gap: 6px !important; flex-shrink: 0 !important; }
          .lh-cat-btn.active { border-color: #2563eb !important; background: #eff6ff !important; }
          .lh-sidebar-title { display: none !important; }
          .lh-level-container { overflow-x: auto !important; white-space: nowrap !important; display: flex !important; flex-wrap: nowrap !important; gap: 8px !important; padding: 4px 24px 4px 2px !important; box-sizing: border-box; }
          .lh-level-container::-webkit-scrollbar { display: none; }
          .lh-level-btn { padding: 8px 14px !important; flex-shrink: 0 !important; border-radius: 100px !important; }
        }
      `}</style>

      <div className="lh-layout">
        {/* Sidebar */}
        <aside
          className="lh-sidebar"
          style={{
            width: 260,
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            background: "#fff",
            borderRadius: 16,
            border: "1px solid #e2e8f0",
            boxShadow: "0 1px 8px rgba(0,0,0,0.03)",
            padding: "16px 8px",
            position: "sticky",
            top: 90,
          }}
        >
          <p
            className="lh-sidebar-title"
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: "#94a3b8",
              letterSpacing: 1.8,
              textTransform: "uppercase",
              padding: "0 12px",
              marginBottom: 12,
            }}
          >
            หมวดหมู่
          </p>

          <div className="lh-scroll-hint">
            <span>↔</span> เลื่อนสไลด์ซ้าย-ขวา เพื่อดูหมวดหมู่เพิ่มเติม{" "}
            <span>↔</span>
          </div>

          <div className="lh-scroll-wrapper">
            <div
              className="lh-sidebar-inner"
              style={{ display: "flex", flexDirection: "column", gap: 4 }}
            >
              {visibleCategories.map((cat) => {
                const count = allowedCourses.filter(
                  (c) => cat.id === "all" || c.category === cat.id
                ).length;
                const isActive = activeCategory === cat.id;

                return (
                  <button
                    key={cat.id}
                    className={`lh-cat-btn${isActive ? " active" : ""}`}
                    onClick={() => {
                      setActiveCategory(cat.id);
                      setCurrentPage(1);
                    }}
                  >
                    <span style={{ fontSize: 15 }}>{cat.icon}</span>
                    <span style={{ flex: 1, textAlign: "left" }}>
                      {cat.label}
                    </span>
                    <span
                      style={{
                        background: isActive ? "#2563eb" : "#f1f5f9",
                        color: isActive ? "#fff" : "#64748b",
                        borderRadius: 10,
                        padding: "2px 8px",
                        fontSize: 11,
                        fontWeight: 700,
                        minWidth: 22,
                        textAlign: "center",
                      }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Course area */}
        <div style={{ flex: 1, minWidth: 0, width: "100%" }}>
          <div className="lh-scroll-hint">
            <span>↔</span> เลื่อนสไลด์เพื่อเปลี่ยนระดับชั้นเรียน <span>↔</span>
          </div>

          <div className="lh-scroll-wrapper" style={{ marginBottom: 20 }}>
            <div className="lh-level-container" style={{ margin: 0 }}>
              {levels
                .filter(
                  (lvl) =>
                    !isLoggedIn ||
                    userRole === "teacher" ||
                    lvl.id === "all" ||
                    lvl.id === userLevel ||
                    lvl.label === userLevel
                )
                .map((lvl) => (
                  <button
                    key={lvl.id}
                    className="lh-level-btn"
                    onClick={() => {
                      setActiveLevel(lvl.id);
                      setCurrentPage(1);
                    }}
                    style={{
                      padding: "8px 18px",
                      borderRadius: "100px",
                      border: "1px solid",
                      borderColor:
                        activeLevel === lvl.id ? "#2563eb" : "#e2e8f0",
                      background:
                        activeLevel === lvl.id ? "#2563eb" : "#fff",
                      color: activeLevel === lvl.id ? "#fff" : "#64748b",
                      fontSize: "13px",
                      fontWeight: "600",
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                  >
                    {lvl.label}
                  </button>
                ))}
            </div>
          </div>

          <p
            style={{
              color: "#64748b",
              fontSize: 12,
              marginBottom: 14,
              paddingLeft: 2,
            }}
          >
            พบ{" "}
            <strong style={{ color: "#1e293b" }}>{filtered.length}</strong>{" "}
            รายวิชา
            {search && (
              <span style={{ color: "#2563eb" }}> · "{search}"</span>
            )}
            {filtered.length > 0 && (
              <span style={{ color: "#94a3b8" }}>
                {" "}
                · แสดง {ITEMS_PER_PAGE} วิชา/หน้า
                {totalPages > 1 && ` · หน้า ${safePage}/${totalPages}`}
              </span>
            )}
          </p>

          {loadingCourses ? (
            <p
              style={{
                textAlign: "center",
                padding: "40px",
                color: "#64748b",
              }}
            >
              กำลังโหลดข้อมูลรายวิชาจากฐานข้อมูล...
            </p>
          ) : filtered.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "48px 20px",
                background: "#fff",
                borderRadius: 16,
                border: "1px dashed #cbd5e1",
                color: "#64748b",
              }}
            >
              <p style={{ fontSize: 15, fontWeight: 600, margin: "0 0 6px" }}>
                ไม่พบรายวิชา
              </p>
              <p style={{ fontSize: 13, margin: 0, color: "#94a3b8" }}>
                ลองเปลี่ยนหมวดหมู่ ระดับชั้น หรือคำค้นหา
              </p>
            </div>
          ) : (
            <div className="lh-grid">
              {currentItems.map((course) => {
                const isTeacherAssigned = teacherCourses.includes(course.id);
                const isStudentRegistered = registeredCourses.includes(
                  course.id
                );
                const courseColor = course.color || "#2563eb";

                return (
                  <div
                    key={course.id}
                    className="lh-card"
                    style={{
                      "--course-color": course.color || "#2563eb",
                      position: "relative",
                    }}
                    onClick={() => handleCourseAction(course.id)}
                  >
                    <div
                      style={{
                        height: 4,
                        background: `linear-gradient(90deg,${courseColor},${courseColor}88)`,
                      }}
                    />

                    {userRole === "teacher" && (
                      <button
                        className="lh-edit-btn"
                        title="แก้ไขข้อมูลรายวิชา"
                        onClick={(e) => handleEditCourse(e, course)}
                      >
                        แก้ไข
                      </button>
                    )}

                    <div
                      style={{
                        padding: "18px 14px 14px",
                        textAlign: "center",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#94a3b8",
                          letterSpacing: "0.5px",
                        }}
                      >
                        {course.subject_code || course.id}
                      </div>
                      <div
                        style={{
                          minHeight: "48px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <h3
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            lineHeight: 1.4,
                            color: "#1e293b",
                            wordBreak: "break-word",
                          }}
                        >
                          {course.subject}
                        </h3>
                      </div>
                      <p
                        style={{
                          fontSize: 12,
                          color: courseColor,
                          fontWeight: 600,
                          margin: 0,
                        }}
                      >
                        {course.teacher || "คุณครูผู้สอน"}
                      </p>
                    </div>

                    <div
                      style={{
                        width: "100%",
                        height: 140,
                        overflow: "hidden",
                        background: "#f8fafc",
                      }}
                    >
                      <img
                        className="lh-card-image"
                        src={
                          course.image ||
                          "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500"
                        }
                        alt={course.subject || "รายวิชา"}
                        loading="lazy"
                        decoding="async"
                        width="500"
                        height="140"
                        style={{
  width: "100%",
  height: "100%",
  objectFit: "cover",
  objectPosition: course.image_position || "50% 50%",
}}
                      />
                    </div>

                    <div
                      style={{
                        padding: "14px",
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
                      <p
                        style={{
                          fontSize: 12,
                          color: "#64748b",
                          lineHeight: 1.5,
                          flex: 1,
                          margin: 0,
                          overflow: "hidden",
                          display: "-webkit-box",
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: "vertical",
                        }}
                      >
                        {course.description || "ไม่มีคำอธิบายรายวิชา"}
                      </p>

                      <div
                        style={{
                          display: "flex",
                          gap: 6,
                          width: "100%",
                          marginTop: "auto",
                        }}
                      >
                        {userRole === "teacher" ? (
                          isTeacherAssigned ? (
                            <button
                              className="lh-course-action"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCourseAction(course.id);
                              }}
                              style={{
                                width: "100%",
                                padding: "9px",
                                borderRadius: 10,
                                border: "none",
                                background: `${courseColor}18`,
                                color: courseColor,
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: "pointer",
                                transition: "all 0.2s",
                              }}
                            >
                              จัดการห้องเรียน →
                            </button>
                          ) : (
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns: "1fr 1.2fr",
                                gap: 4,
                                width: "100%",
                              }}
                            >
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCourseAction(course.id);
                                }}
                                style={{
                                  padding: "8px 2px",
                                  borderRadius: 10,
                                  border: "1px solid #cbd5e1",
                                  background: "#fff",
                                  color: "#475569",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                🔍 รายละเอียด
                              </button>
                              <button
                                disabled={isSubmitting === course.id}
                                onClick={(e) =>
                                  handleTeacherRegister(e, course)
                                }
                                style={{
                                  padding: "8px 2px",
                                  borderRadius: 10,
                                  border: "none",
                                  background: "#2563eb",
                                  color: "#fff",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  opacity:
                                    isSubmitting === course.id ? 0.6 : 1,
                                  whiteSpace: "nowrap",
                                }} 
                              >
                                {isSubmitting === course.id
                                  ? "บันทึก..."
                                  : "สอนวิชานี้"}
                              </button>
                            </div>
                          )
                        ) : isStudentRegistered ? (
                          <button
                            className="lh-course-action"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCourseAction(course.id);
                            }}
                            style={{
                              width: "100%",
                              padding: "9px",
                              borderRadius: 10,
                              border: "none",
                              background: `${courseColor}18`,
                              color: courseColor,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: "pointer",
                              transition: "all 0.2s",
                            }}
                          >
                            เข้าสู่ห้องเรียน →
                          </button>
                        ) : (
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1.1fr",
                              gap: 4,
                              width: "100%",
                            }}
                          >
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCourseAction(course.id);
                              }}
                              style={{
                                padding: "8px 2px",
                                borderRadius: 10,
                                border: "1px solid #cbd5e1",
                                background: "#fff",
                                color: "#475569",
                                fontSize: "11px",
                                fontWeight: 600,
                                cursor: "pointer",
                                whiteSpace: "nowrap",
                              }}
                            >
                              🔍 รายละเอียด
                            </button>
                            <button
                              disabled={isSubmitting === course.id}
                              onClick={(e) => handleQuickRegister(e, course)}
                              style={{
                                padding: "8px 2px",
                                borderRadius: 10,
                                border: "none",
                                background: "#10b981",
                                color: "#fff",
                                fontSize: "11px",
                                fontWeight: 700,
                                cursor: "pointer",
                                opacity:
                                  isSubmitting === course.id ? 0.6 : 1,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {isSubmitting === course.id
                                ? "บันทึก..."
                                : "📝 ลงทะเบียน"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination — แสดงเมื่อมีมากกว่า 1 หน้า */}
          {totalPages > 1 && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 6,
                marginTop: 40,
                width: "100%",
                flexWrap: "wrap",
              }}
            >
              <button
                onClick={() => goToPage(Math.max(safePage - 1, 1))}
                disabled={safePage === 1}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  border: "1px solid #e2e8f0",
                  background: safePage === 1 ? "#f8fafc" : "#fff",
                  color: safePage === 1 ? "#94a3b8" : "#1e293b",
                  cursor: safePage === 1 ? "not-allowed" : "pointer",
                  fontSize: 14,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ‹
              </button>

              {pageNumbers.map((item, idx) =>
                item === "…" ? (
                  <span
                    key={`e-${idx}`}
                    style={{
                      color: "#94a3b8",
                      padding: "0 4px",
                      fontSize: 13,
                    }}
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    onClick={() => goToPage(item)}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      border:
                        safePage === item ? "none" : "1px solid #e2e8f0",
                      background: safePage === item ? "#2563eb" : "#fff",
                      color: safePage === item ? "#fff" : "#1e293b",
                      cursor: "pointer",
                      fontSize: 13,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                onClick={() => goToPage(Math.min(safePage + 1, totalPages))}
                disabled={safePage === totalPages}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  border: "1px solid #e2e8f0",
                  background:
                    safePage === totalPages ? "#f8fafc" : "#fff",
                  color:
                    safePage === totalPages ? "#94a3b8" : "#1e293b",
                  cursor:
                    safePage === totalPages ? "not-allowed" : "pointer",
                  fontSize: 14,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ›
              </button>

              <span
                style={{
                  marginLeft: 8,
                  fontSize: 12,
                  color: "#64748b",
                  fontWeight: 500,
                }}
              >
                หน้า {safePage}/{totalPages}
              </span>
            </div>
          )}
        </div>
      </div>

      <footer
        style={{
          background: "#1e293b",
          color: "#94a3b8",
          textAlign: "center",
          padding: "16px",
          fontSize: 12,
          marginTop: 40,
        }}
      >
        © 2026 เทคโนโลยีวิชาชีพท่าบ่อ — ระบบจัดการเรียนรู้ออนไลน์
      </footer>
    </>
  );
}