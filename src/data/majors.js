// src/data/majors.js
// แปลง "ชื่อสาขา" ให้เป็น category id (ใช้กรองรายวิชา) และเส้นทางหน้าห้องเรียนของสาขา

// category ที่ทุกสาขาเรียนร่วมกัน
export const SHARED_CATEGORIES = ["general", "english"];

// id   = category id ในไฟล์รายวิชา (data/courses/<id>/...)
// slug = ส่วนท้าย URL ของหน้าห้องเรียนสาขา (/department/<slug>)
const MAJORS = [
  { id: "digital-business", slug: "digital-business", names: ["เทคโนโลยีธุรกิจดิจิทัล", "ธุรกิจดิจิทัล"] },
  { id: "accounting", slug: "accounting", names: ["การบัญชี", "บัญชี"] },
  { id: "marketing", slug: "marketing", names: ["การตลาด"] },
  { id: "hospital-business", slug: "healthcare-management", names: ["การจัดการธุรกิจสถานพยาบาล", "ธุรกิจสถานพยาบาล", "สถานพยาบาล"] },
  { id: "hotel", slug: "hotel", names: ["การโรงแรม", "โรงแรม"] },
  { id: "tourism", slug: "tourism", names: ["การท่องเที่ยว", "ท่องเที่ยว"] },
  { id: "logistics", slug: "logistics", names: ["โลจิสติกส์"] },
  { id: "food-nutrition", slug: "food-nutrition", names: ["อาหารและโภชนาการ", "โภชนาการ"] },
  { id: "automotive", slug: "automotive", names: ["ช่างยนต์", "ยานยนต์"] },
  { id: "electrical", slug: "electrical", names: ["ช่างไฟฟ้า", "ไฟฟ้ากำลัง", "ไฟฟ้า"] },
  { id: "electronics", slug: "electronics", names: ["อิเล็กทรอนิกส์"] },
  { id: "architecture", slug: "architecture", names: ["สถาปัตยกรรม"] },
  { id: "retail-management", slug: "retail-management", names: ["การจัดการธุรกิจค้าปลีก", "ธุรกิจค้าปลีก", "ค้าปลีก"] },
];

// เรียงชื่อยาวก่อน เพื่อให้จับคู่ชื่อที่เจาะจงกว่าก่อนเสมอ
const NAME_LIST = MAJORS.flatMap((m) => m.names.map((n) => ({ id: m.id, name: n }))).sort(
  (a, b) => b.name.length - a.name.length
);

/**
 * รับค่าสาขาในรูปแบบใดก็ได้ ("ช่างไฟฟ้า", "สาขาช่างไฟฟ้า", "electrical")
 * คืนค่า category id เช่น "electrical" ถ้าไม่รู้จักจะคืน ""
 */
export function resolveMajorCategory(raw) {
  if (!raw) return "";
  const text = String(raw).trim().replace(/^สาขา(วิชา)?/, "").trim();
  if (!text) return "";

  const byId = MAJORS.find((m) => m.id === text || m.slug === text);
  if (byId) return byId.id;

  const hit = NAME_LIST.find((n) => text.includes(n.name));
  return hit ? hit.id : "";
}

/**
 * เส้นทางห้องเรียนของสาขาตัวเอง เช่น ("ช่างไฟฟ้า", "ปวช.2") -> "/department/electrical?year=2"
 * ถ้าไม่รู้จักสาขา จะคืน "/courses" เป็นค่าสำรอง (ปวส.1 -> ?level=ปวส&year=1)
 */
export function getDepartmentPath(rawMajor, rawLevel) {
  const id = resolveMajorCategory(rawMajor);
  const dept = MAJORS.find((m) => m.id === id);
  if (!dept) return "/courses";

  const levelText = String(rawLevel || "");
  const level = levelText.includes("ปวส") ? "ปวส" : "ปวช";
  const match = levelText.match(/(\d)\s*$/);

  const params = new URLSearchParams({ level });
  if (match) params.set("year", match[1]);
  return `/department/${dept.slug}?${params.toString()}`;
}

// ชื่อ key ใน localStorage ที่หน้าล็อกอินใช้เก็บสาขาของนักเรียน (Login.jsx เก็บไว้ที่ userMajor)
const MAJOR_STORAGE_KEYS = ["userMajor", "userDepartment", "userDept"];

export function getStoredMajor() {
  for (const key of MAJOR_STORAGE_KEYS) {
    const value = localStorage.getItem(key);
    if (value) return value;
  }
  return "";
}