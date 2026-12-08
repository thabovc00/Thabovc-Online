import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import LoginHistory from "./components/LoginHistory";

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

export default function LoginHistoryPage() {
  const navigate = useNavigate();
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const role = localStorage.getItem("userRole") || "student";

  const firstName = localStorage.getItem("userFirstName") || "";
  const lastName = localStorage.getItem("userLastName") || "";
  const rawMajor = localStorage.getItem("userMajor") || "";

  useEffect(() => {
    if (!isLoggedIn) navigate("/");
  }, [isLoggedIn, navigate]);

  return (
    <>
      <Navbar />
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "36px 24px" }}>
        <LoginHistory
          username={localStorage.getItem("userName") || ""}
          name={`${firstName} ${lastName}`.trim()}
          level={localStorage.getItem("userLevel") || ""}
          major={role === "teacher" ? "-" : (majorTranslations[rawMajor] || rawMajor)}
          role={role}
        />
      </div>
    </>
  );
}