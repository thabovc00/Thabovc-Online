import { useParams, useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import departmentPages from "./departments";

/* ตัวเลือกหน้าสาขาตาม slug ใน URL เช่น /department/accounting */
export default function DepartmentPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const Page = departmentPages[slug];

  if (!Page) {
    return (
      <>
        <Navbar />
        <div
          style={{
            minHeight: "60vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: 24,
            textAlign: "center",
            fontFamily: '"Noto Sans Thai", "Sarabun", sans-serif',
            color: "#173f78",
          }}
        >
          <h2 style={{ margin: 0 }}>ไม่พบห้องเรียนของสาขานี้</h2>
          <p style={{ margin: 0, color: "#60758e" }}>
            กรุณากลับไปเลือกสาขาวิชาจากหน้าแรกอีกครั้ง
          </p>
          <button
            onClick={() => navigate("/")}
            style={{
              padding: "10px 24px",
              border: "none",
              borderRadius: 12,
              background: "#1e5fae",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            กลับหน้าแรก
          </button>
        </div>
      </>
    );
  }

  return <Page />;
}