import Swal from "sweetalert2";
import { supabase } from "./supabaseClient";
import { categories } from "./data/courses";

/* ───────── ตัวช่วยสำหรับหน้าต่างเพิ่ม/แก้ไขรายวิชา (ใช้ร่วมกันทุกหน้า) ───────── */
export const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500";
export const SHORT_DESC_MAX = 160; // คำอธิบายสั้นบนการ์ด (การ์ดแสดงสูงสุด 3 บรรทัด)
export const LEVEL_IDS = ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1", "ปวส.2"];

// กันอักขระพิเศษ (เช่น เครื่องหมายคำพูด) ทำให้ HTML ในหน้าต่างเพี้ยน
export const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// ตัวเลือกหมวดหมู่ใช้รายการเดียวกับหน้ารายวิชา (ถ้าค่าเดิมไม่อยู่ในรายการ จะคงค่าเดิมไว้ ไม่เปลี่ยนเอง)
export const categoryOptions = (selected) => {
  const list = categories.filter((c) => c.id !== "all");
  const known = list.some((c) => c.id === selected);
  const extra = selected && !known ? `<option value="${esc(selected)}" selected>${esc(selected)}</option>` : "";
  return (
    extra +
    list
      .map((c) => `<option value="${esc(c.id)}" ${c.id === selected ? "selected" : ""}>${esc(c.label)}</option>`)
      .join("")
  );
};

export const levelOptions = (selected) =>
  LEVEL_IDS.map((l) => `<option value="${l}" ${l === selected ? "selected" : ""}>${l}</option>`).join("");

export const LABEL_STYLE = 'style="font-weight:600; color:#334155;"';
export const INPUT_STYLE = 'style="width:100%; margin:4px 0 0; font-size:13px;"';

// ช่องลิงก์รูปภาพ + ตัวอย่างรูป
export const imageFieldHtml = (image) => `
  <div>
    <label ${LABEL_STYLE}>ลิงก์รูปภาพปกวิชา (URL):</label>
    <input id="swal-image" class="swal2-input" value="${esc(image)}" placeholder="https://..." ${INPUT_STYLE}>
    <img id="swal-image-preview" src="${esc(image)}" alt=""
      style="display:${image ? "block" : "none"}; width:100%; height:130px; object-fit:cover; border-radius:10px; margin-top:8px; border:1px solid #e2e8f0;"
      onerror="this.style.display='none'">
  </div>`;

const textareaFieldHtml = ({ id, label, value, placeholder, height }) => `
  <div>
    <label ${LABEL_STYLE}>${label}</label>
    <textarea id="${id}" class="swal2-textarea"
      placeholder="${esc(placeholder)}"
      style="width:100%; margin:4px 0 0; font-size:13px; height:${height}px; line-height:1.5;">${esc(value)}</textarea>
  </div>`;

// ช่องข้อความ 4 ส่วน:
//   description  = คำอธิบายสั้น (การ์ดหน้ารายวิชา)
//   content      = คำอธิบายรายวิชาหลัก (หน้ารายละเอียดวิชา)
//   objectives   = จุดประสงค์รายวิชา (หน้ารายละเอียดวิชา)
//   competencies = สมรรถนะรายวิชา (หน้ารายละเอียดวิชา)
export const descriptionFieldsHtml = ({
  description = "",
  content = "",
  objectives = "",
  competencies = "",
} = {}) => `
  <div>
    <label ${LABEL_STYLE}>คำอธิบายสั้น (แสดงบนการ์ดในหน้ารายวิชา):</label>
    <textarea id="swal-description" class="swal2-textarea" maxlength="${SHORT_DESC_MAX}"
      placeholder="แนะนำวิชาสั้น ๆ 1–2 ประโยค"
      style="width:100%; margin:4px 0 0; font-size:13px; height:70px; line-height:1.5;">${esc(description)}</textarea>
    <div id="swal-desc-count" style="text-align:right; font-size:11px; color:#94a3b8;">${String(description || "").length}/${SHORT_DESC_MAX}</div>
  </div>
  ${textareaFieldHtml({
    id: "swal-content",
    label: "คำอธิบายรายวิชาหลัก (แสดงเต็มในหน้ารายละเอียดวิชา):",
    value: content,
    placeholder: "อธิบายภาพรวมของรายวิชา เนื้อหา และสิ่งที่ผู้เรียนจะได้รับ...",
    height: 140,
  })}
  ${textareaFieldHtml({
    id: "swal-objectives",
    label: "🎯 จุดประสงค์รายวิชา (แสดงในหน้ารายละเอียดวิชา):",
    value: objectives,
    placeholder: "พิมพ์ได้หลายข้อ ขึ้นบรรทัดใหม่เพื่อแยกแต่ละข้อ",
    height: 100,
  })}
  ${textareaFieldHtml({
    id: "swal-competencies",
    label: "⚡ สมรรถนะรายวิชา (แสดงในหน้ารายละเอียดวิชา):",
    value: competencies,
    placeholder: "พิมพ์ได้หลายข้อ ขึ้นบรรทัดใหม่เพื่อแยกแต่ละข้อ",
    height: 100,
  })}`;

// อ่านค่า 4 ช่องข้อความข้างบนจากหน้าต่างที่เปิดอยู่
export const readDescriptionFields = () => ({
  description: document.getElementById("swal-description").value.trim(),
  content: document.getElementById("swal-content").value.trim(),
  objectives: document.getElementById("swal-objectives").value.trim(),
  competencies: document.getElementById("swal-competencies").value.trim(),
});

// ผูกการทำงานเมื่อหน้าต่างเปิด: ตัวอย่างรูปอัปเดตตามลิงก์ และตัวนับตัวอักษรคำอธิบายสั้น
export const setupCourseDialog = () => {
  const imageInput = document.getElementById("swal-image");
  const preview = document.getElementById("swal-image-preview");
  imageInput?.addEventListener("input", () => {
    const v = imageInput.value.trim();
    if (v) {
      preview.src = v;
      preview.style.display = "block";
    } else {
      preview.style.display = "none";
    }
  });

  const desc = document.getElementById("swal-description");
  const counter = document.getElementById("swal-desc-count");
  desc?.addEventListener("input", () => {
    counter.textContent = `${desc.value.length}/${SHORT_DESC_MAX}`;
  });
};

/**
 * เปิดหน้าต่างแก้ไขรายวิชา แล้วบันทึกลง Supabase
 * @param {string} courseId
 * @returns {Promise<object|null>} ค่าที่บันทึกแล้ว (หรือ null ถ้ายกเลิก/ผิดพลาด)
 */
export async function openEditCourseDialog(courseId) {
  try {
    const { data: currentData, error: fetchErr } = await supabase
      .from("courses")
      .select("*")
      .eq("id", courseId)
      .single();

    if (fetchErr) throw fetchErr;

    // ระดับชั้นปัจจุบัน (เก็บเป็น array เช่น ["ปวช.1"] หรือ string)
    const currentLevel = Array.isArray(currentData.level)
      ? currentData.level[0]
      : currentData.level || "ปวช.1";

    const { value: formValues } = await Swal.fire({
      title: "✏️ แก้ไขข้อมูลรายวิชา",
      html: `
        <div style="text-align: left; font-size: 13px; display: flex; flex-direction: column; gap: 12px; max-height: 75vh; overflow-y: auto; padding-right: 5px;">
          <div>
            <label ${LABEL_STYLE}>รหัสวิชา:</label>
            <input id="swal-subject-code" class="swal2-input" value="${esc(currentData.subject_code || currentData.id)}" ${INPUT_STYLE} disabled>
          </div>
          <div>
            <label ${LABEL_STYLE}>ชื่อรายวิชา:</label>
            <input id="swal-subject" class="swal2-input" value="${esc(currentData.subject)}" ${INPUT_STYLE}>
          </div>
          <div>
            <label ${LABEL_STYLE}>ชื่อคุณครูผู้สอน:</label>
            <input id="swal-teacher-name" class="swal2-input" value="${esc(currentData.teacher)}" ${INPUT_STYLE}>
          </div>
          <div style="display:flex; gap:10px;">
            <div style="flex:1;">
              <label ${LABEL_STYLE}>หมวดหมู่ / สาขา:</label>
              <select id="swal-category" class="swal2-select" style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;">
                ${categoryOptions(currentData.category)}
              </select>
            </div>
            <div style="flex:1;">
              <label ${LABEL_STYLE}>ระดับชั้น:</label>
              <select id="swal-level" class="swal2-select" style="width:100%; margin:4px 0 0; font-size:13px; padding:8px;">
                ${levelOptions(currentLevel)}
              </select>
            </div>
          </div>
          ${imageFieldHtml(currentData.image || "")}
          ${descriptionFieldsHtml(currentData)}
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "บันทึกการแก้ไข",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#16a34a",
      width: "550px",
      didOpen: setupCourseDialog,
      preConfirm: () => {
        const subject = document.getElementById("swal-subject").value.trim();
        const teacher = document.getElementById("swal-teacher-name").value.trim();
        const category = document.getElementById("swal-category").value;
        const level = document.getElementById("swal-level").value;
        const image = document.getElementById("swal-image").value.trim();

        if (!subject) {
          Swal.showValidationMessage("กรุณากรอกชื่อรายวิชา");
          return false;
        }

        return {
          subject,
          teacher: teacher || currentData.teacher,
          category,
          level: [level],
          image: image || currentData.image || FALLBACK_IMAGE,
          ...readDescriptionFields(),
        };
      },
    });

    if (!formValues) return null;

    Swal.showLoading();
    const { error: updateErr } = await supabase
      .from("courses")
      .update(formValues)
      .eq("id", courseId);

    if (updateErr) throw updateErr;

    await Swal.fire({ icon: "success", title: "อัปเดตข้อมูลสำเร็จ!", timer: 1200, showConfirmButton: false });
    return formValues;
  } catch (err) {
    Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    return null;
  }
}