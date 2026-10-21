/* รายชื่อสาขาทั้งหมด ใช้ร่วมกันระหว่างหน้าแรก หน้าสาขา และตัวสลับสาขา
   levels = ระดับที่เปิดห้องเรียนของสาขานั้น (ปวช = ประกาศนียบัตรวิชาชีพ, ปวส = ชั้นสูง) */
export const DEPARTMENT_LIST = [
  {
    "id": 1,
    "slug": "digital-business",
    "name": "เทคโนโลยีธุรกิจดิจิทัล",
    "level": "ปวช",
    "color": "#2388ed",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 2,
    "slug": "accounting",
    "name": "การบัญชี",
    "level": "ปวช",
    "color": "#0f766e",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 3,
    "slug": "marketing",
    "name": "การตลาด",
    "level": "ปวช",
    "color": "#e11d48",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 4,
    "slug": "healthcare-management",
    "name": "การจัดการธุรกิจสถานพยาบาล",
    "level": "ปวช",
    "color": "#0891b2",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 5,
    "slug": "hotel",
    "name": "การโรงแรม",
    "level": "ปวช",
    "color": "#9333ea",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 6,
    "slug": "tourism",
    "name": "การท่องเที่ยว",
    "level": "ปวช",
    "color": "#ea580c",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 7,
    "slug": "logistics",
    "name": "โลจิสติกส์",
    "level": "ปวช",
    "color": "#4f46e5",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 8,
    "slug": "food-nutrition",
    "name": "อาหารและโภชนาการ",
    "level": "ปวช",
    "color": "#65a30d",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 9,
    "slug": "automotive",
    "name": "ช่างยนต์",
    "level": "ปวช",
    "color": "#475569",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 10,
    "slug": "electrical",
    "name": "ไฟฟ้า",
    "level": "ปวช",
    "color": "#d97706",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 11,
    "slug": "electronics",
    "name": "อิเล็กทรอนิกส์",
    "level": "ปวช",
    "color": "#0ea5e9",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 12,
    "slug": "architecture",
    "name": "สถาปัตยกรรม",
    "level": "ปวช",
    "color": "#b45309",
    "levels": [
      "ปวช",
      "ปวส"
    ]
  },
  {
    "id": 13,
    "slug": "retail-management",
    "name": "การจัดการธุรกิจค้าปลีก",
    "level": "ปวส",
    "color": "#be185d",
    "levels": [
      "ปวส"
    ]
  }
];

export const getSlug = (id) => DEPARTMENT_LIST.find((d) => d.id === id)?.slug;