import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import CoursesPage from "./CoursesPage";
import CourseDetail from "./CourseDetail";
import HomePage from "./HomePage";
import AnnouncementPage from "./AnnouncementPage";
import ExamMidterm from "./ExamMidterm"; // เพิ่มการนำเข้า ExamMidterm
import ExamFinal from "./ExamFinal"; // เพิ่มการนำเข้า ExamFinal
// Import โซน Components
import Login from "./components/Login"; 
import Register from "./components/Register"; 
import RegisterTeacher from "./components/RegisterTeacher"; // เพิ่มการนำเข้า RegisterTeacher
import ProfilePage from "./ProfilePage";
import TeacherProfilePage from "./TeacherProfilePage";
import ScheduleTable from "./ScheduleTable"; // เพิ่มการนำเข้า ScheduleTable
import DepartmentPage from "./DepartmentPage"; // เพิ่มการนำเข้า DepartmentPage
import RegistrationFormPage from "./RegistrationFormPage.jsx";
import LoginHistoryPage from "./LoginHistoryPage"; // หน้าประวัติการใช้งาน
import TeacherAttendancePage from "./TeacherAttendancePage"; // เช็คชื่อ (ครู)
import StudentCheckInPage from "./StudentCheckInPage"; // เช็คชื่อ (นักเรียน)
import { PresenceTracker } from "./onlinePresence"; // นับผู้ใช้ที่ออนไลน์ตอนนี้ (ไม่เขียนลงฐานข้อมูล)

function App() {
  return (
    <BrowserRouter>
      <PresenceTracker />
      <Routes>
        {/* ✅ บังคับให้หน้าแรกสุด (/) เป็นหน้าคอร์สเรียนตามที่ต้องการ */}
        <Route path="/" element={<HomePage />} />
        
        {/* เส้นทางอื่นๆ สำหรับเข้าหน้า Login และ Register */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      <Route path="/register-teacher" element={<RegisterTeacher />} />
        {/* หน้าหลักและเมนูต่างๆ */}
        <Route path="/HomePage" element={<HomePage />} /> 
        <Route path="/courses" element={<CoursesPage />} /> {/* มีไว้สำหรับเวลาพิมพ์ /courses ตรงๆ */}
        <Route path="/course/:courseId" element={<CourseDetail />} />
        <Route path="/ContactPage" element={<Navigate to="/" replace />} /> {/* เลิกใช้หน้าติดต่อแล้ว: ลิงก์เก่าพากลับหน้าแรก */}
        <Route path="/AnnouncementPage" element={<AnnouncementPage />} />
        <Route path="/teacher-profile" element={<TeacherProfilePage />} />
        <Route path="/schedule" element={<ScheduleTable />} />
        <Route path="/exam-midterm" element={<ExamMidterm />} /> {/* เพิ่มเส้นทางสำหรับ ExamMidterm */}
        <Route path="/exam-final" element={<ExamFinal />} /> {/* เพิ่มเส้นทางสำหรับ ExamFinal */}
        <Route path="/department/:slug" element={<DepartmentPage />} /> {/* เพิ่มเส้นทางสำหรับ DepartmentPage */}
        <Route path="/registration-form" element={<RegistrationFormPage />} />
        {/* หน้าข้อมูลส่วนตัว */}
        <Route path="/profile" element={<ProfilePage />} /> 
        <Route path="/login-history" element={<LoginHistoryPage />} />
        <Route path="/attendance" element={<TeacherAttendancePage />} />
        <Route path="/check-in/:courseId" element={<StudentCheckInPage />} />
        
        
      </Routes>
    </BrowserRouter>
  );
}

export default App;