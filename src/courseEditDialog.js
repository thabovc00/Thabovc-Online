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

// ตำแหน่งโฟกัสของรูปปก (object-position) เก็บเป็นข้อความ เช่น "50% 30%"
export const DEFAULT_IMAGE_POS = "50% 50%";
const PREVIEW_ASPECT = "16 / 9"; // ปรับให้ตรงกับสัดส่วนรูปบนการ์ดรายวิชาจริง

const parsePos = (pos) => {
  const m = /(-?[\d.]+)%\s+(-?[\d.]+)%/.exec(pos || "");
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : [50, 50];
};

// ช่องลิงก์รูปภาพ + กรอบตัวอย่างที่ลากเลื่อนตำแหน่งได้
export const imageFieldHtml = (image, pos = DEFAULT_IMAGE_POS) => {
  const [x, y] = parsePos(pos);
  const rowStyle = "display:flex; gap:10px; margin-top:6px; align-items:center; font-size:12px; color:#475569;";
  return `
  <div>
    <label ${LABEL_STYLE}>ลิงก์รูปภาพปกวิชา (URL):</label>
    <input id="swal-image" class="swal2-input" value="${esc(image)}" placeholder="https://..." ${INPUT_STYLE}>
    <div id="swal-img-wrap" style="display:${image ? "block" : "none"}; margin-top:8px;">
      <div style="font-size:12px; color:#64748b; margin-bottom:4px;">ลากภาพเพื่อเลื่อนตำแหน่ง หรือใช้แถบเลื่อนด้านล่าง</div>
      <div id="swal-img-box"
        style="position:relative; width:100%; aspect-ratio:${PREVIEW_ASPECT}; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0; background:#f1f5f9; cursor:grab; touch-action:none; user-select:none;">
        <img id="swal-image-preview" src="${esc(image)}" alt="" referrerpolicy="no-referrer" draggable="false"
          style="width:100%; height:100%; object-fit:cover; object-position:${x}% ${y}%; display:block; pointer-events:none;"
          onerror="this.style.visibility='hidden'" onload="this.style.visibility='visible'">
      </div>
      <div style="${rowStyle}">
        <span style="width:56px; text-align:left;">ซ้าย–ขวา</span>
        <input id="swal-img-x" type="range" min="0" max="100" value="${x}" style="flex:1; margin:0;">
      </div>
      <div style="${rowStyle}">
        <span style="width:56px; text-align:left;">บน–ล่าง</span>
        <input id="swal-img-y" type="range" min="0" max="100" value="${y}" style="flex:1; margin:0;">
      </div>
      <button type="button" id="swal-img-reset"
        style="margin-top:8px; font-size:12px; padding:4px 10px; border:1px solid #cbd5e1; background:#fff; color:#475569; border-radius:8px; cursor:pointer;">
        รีเซ็ตตำแหน่ง
      </button>
    </div>
    <input type="hidden" id="swal-image-pos" value="${x}% ${y}%">
  </div>`;
};

// อ่านตำแหน่งรูปปกจากหน้าต่างที่เปิดอยู่
export const readImagePosition = () =>
  document.getElementById("swal-image-pos")?.value || DEFAULT_IMAGE_POS;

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

// ผูกการทำงานของกรอบตัวอย่างรูป: เปลี่ยนลิงก์, ลากเลื่อน, แถบเลื่อน, รีเซ็ต
const setupImagePositioner = () => {
  const urlInput = document.getElementById("swal-image");
  const wrap = document.getElementById("swal-img-wrap");
  const box = document.getElementById("swal-img-box");
  const img = document.getElementById("swal-image-preview");
  const sx = document.getElementById("swal-img-x");
  const sy = document.getElementById("swal-img-y");
  const hidden = document.getElementById("swal-image-pos");
  const reset = document.getElementById("swal-img-reset");
  if (!urlInput || !box || !img) return;

  let x = Number(sx.value);
  let y = Number(sy.value);

  const apply = () => {
    x = Math.min(100, Math.max(0, x));
    y = Math.min(100, Math.max(0, y));
    img.style.objectPosition = `${x}% ${y}%`;
    sx.value = x;
    sy.value = y;
    hidden.value = `${Math.round(x)}% ${Math.round(y)}%`;
  };

  urlInput.addEventListener("input", () => {
    const v = urlInput.value.trim();
    wrap.style.display = v ? "block" : "none";
    if (v) img.src = v;
  });

  sx.addEventListener("input", () => { x = Number(sx.value); apply(); });
  sy.addEventListener("input", () => { y = Number(sy.value); apply(); });
  reset.addEventListener("click", () => { x = 50; y = 50; apply(); });

  // ลากภาพ: ลากไปทางไหน จุดโฟกัสเลื่อนสวนทาง
  let drag = null;
  box.addEventListener("pointerdown", (e) => {
    box.setPointerCapture(e.pointerId);
    box.style.cursor = "grabbing";
    drag = { px: e.clientX, py: e.clientY, x, y };
  });
  box.addEventListener("pointermove", (e) => {
    if (!drag || !img.naturalWidth) return;
    const bw = box.clientWidth;
    const bh = box.clientHeight;
    const scale = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const overflowX = img.naturalWidth * scale - bw;
    const overflowY = img.naturalHeight * scale - bh;
    if (overflowX > 1) x = drag.x - ((e.clientX - drag.px) / overflowX) * 100;
    if (overflowY > 1) y = drag.y - ((e.clientY - drag.py) / overflowY) * 100;
    apply();
  });
  const end = () => { drag = null; box.style.cursor = "grab"; };
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", end);
};

// ผูกการทำงานเมื่อหน้าต่างเปิด: กรอบรูปปก และตัวนับตัวอักษรคำอธิบายสั้น
export const setupCourseDialog = () => {
  setupImagePositioner();

  const desc = document.getElementById("swal-description");
  const counter = document.getElementById("swal-desc-count");
  desc?.addEventListener("input", () => {
    counter.textContent = `${desc.value.length}/${SHORT_DESC_MAX}`;
  });
};

/**
 * ยืนยันแล้วลบรายวิชา (เช่น กรอกรหัสวิชาผิด) ครูทุกคนลบได้
 * ลบข้อมูลที่อ้างอิงวิชานี้ก่อน (ลิงก์บทเรียน, การลงทะเบียน, รายชื่อผู้สอน) แล้วจึงลบตัววิชา
 * @param {{id: string, subject?: string, subject_code?: string}} course
 * @returns {Promise<boolean>} true ถ้าลบสำเร็จ
 */
export async function confirmAndDeleteCourse(course) {
  const username = localStorage.getItem("userName") || "";

  // นับนักเรียนที่ลงทะเบียน และครูท่านอื่นที่สอนอยู่ เพื่อเตือนก่อนลบ
  const [enrollRes, otherTeachersRes] = await Promise.all([
    supabase
      .from("enrollments")
      .select("course_id", { count: "exact", head: true })
      .eq("course_id", course.id),
    supabase
      .from("course_teachers")
      .select("course_id", { count: "exact", head: true })
      .eq("course_id", course.id)
      .neq("username", username),
  ]);
  const enrollCount = enrollRes.count ?? 0;
  const otherTeachers = otherTeachersRes.count ?? 0;

  const warnings = [];
  if (enrollCount > 0) warnings.push(`มีนักเรียนลงทะเบียนวิชานี้แล้ว <b>${enrollCount}</b> คน (การลงทะเบียนจะถูกลบด้วย)`);
  if (otherTeachers > 0) warnings.push(`มีคุณครูท่านอื่นสอนวิชานี้อยู่ <b>${otherTeachers}</b> ท่าน`);

  const result = await Swal.fire({
    icon: "warning",
    title: "ยืนยันการลบรายวิชา?",
    html: `
      <div style="font-size:14px;">ต้องการลบ <b>${esc(course.subject)}</b> (${esc(course.subject_code || course.id)}) ออกจากระบบทั้งหมดใช่หรือไม่?</div>
      ${warnings.length ? `<div style="margin-top:10px; text-align:left; font-size:13px; color:#b45309; background:#fffbeb; border:1px solid #fde68a; border-radius:8px; padding:8px 12px;">⚠️ ${warnings.join("<br>⚠️ ")}</div>` : ""}
      <div style="margin-top:10px; font-size:12px; color:#64748b;">ลบแล้วกู้คืนไม่ได้ รวมถึงลิงก์บทเรียนและแบบทดสอบของวิชานี้</div>
    `,
    showCancelButton: true,
    confirmButtonColor: "#ef4444",
    cancelButtonColor: "#64748b",
    confirmButtonText: "ใช่, ลบวิชานี้",
    cancelButtonText: "ยกเลิก",
  });
  if (!result.isConfirmed) return false;

  try {
    Swal.showLoading();

    for (const table of ["course_links", "enrollments", "course_teachers"]) {
      const { error } = await supabase.from(table).delete().eq("course_id", course.id);
      if (error) throw error;
    }

    const { data: deleted, error: courseErr } = await supabase
      .from("courses")
      .delete()
      .eq("id", course.id)
      .select("id");
    if (courseErr) throw courseErr;
    if (!deleted || deleted.length === 0) throw new Error("ไม่มีสิทธิ์ลบ หรือไม่พบรายวิชานี้");

    await Swal.fire({ icon: "success", title: "ลบรายวิชาสำเร็จ", timer: 1200, showConfirmButton: false });
    return true;
  } catch (err) {
    await Swal.fire("เกิดข้อผิดพลาด", `ไม่สามารถลบวิชาได้: ${err.message}`, "error");
    return false;
  }
}

/**
 * เปิดหน้าต่างแก้ไขรายวิชา แล้วบันทึกลง Supabase
 * ในหน้าต่างมีปุ่ม "ลบรายวิชา" (สีแดง) สำหรับกรณีกรอกรหัสวิชาผิด
 * @param {string} courseId
 * @returns {Promise<object|null>} ค่าที่บันทึกแล้ว, { deleted: true, id } ถ้าลบวิชา, หรือ null ถ้ายกเลิก/ผิดพลาด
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

    const result = await Swal.fire({
      title: "แก้ไขข้อมูลรายวิชา",
      html: `
        <div style="text-align: left; font-size: 13px; display: flex; flex-direction: column; gap: 12px; max-height: 75vh; overflow-y: auto; padding-right: 5px;">
          <div>
            <label ${LABEL_STYLE}>รหัสวิชา:</label>
            <input id="swal-subject-code" class="swal2-input" value="${esc(currentData.subject_code || currentData.id)}" ${INPUT_STYLE}>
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
          ${imageFieldHtml(currentData.image || "", currentData.image_position)}
          ${descriptionFieldsHtml(currentData)}
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      showDenyButton: true, // ปุ่มลบรายวิชา (กรณีกรอกรหัสวิชาผิด)
      confirmButtonText: "บันทึกการแก้ไข",
      denyButtonText: "ลบรายวิชา",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#16a34a",
      denyButtonColor: "#ef4444",
      width: "550px",
      didOpen: setupCourseDialog,
      preConfirm: async () => {
        const subjectCode = document.getElementById("swal-subject-code").value.trim();
        const subject = document.getElementById("swal-subject").value.trim();
        const teacher = document.getElementById("swal-teacher-name").value.trim();
        const category = document.getElementById("swal-category").value;
        const level = document.getElementById("swal-level").value;
        const image = document.getElementById("swal-image").value.trim();

        if (!subjectCode) {
          Swal.showValidationMessage("กรุณากรอกรหัสวิชา");
          return false;
        }
        if (!subject) {
          Swal.showValidationMessage("กรุณากรอกชื่อรายวิชา");
          return false;
        }

        // กันรหัสวิชาซ้ำกับวิชาอื่น (เช็คเฉพาะเมื่อมีการเปลี่ยนรหัส)
        if (subjectCode !== (currentData.subject_code || currentData.id)) {
          const { data: dup, error: dupErr } = await supabase
            .from("courses")
            .select("id")
            .eq("subject_code", subjectCode)
            .neq("id", courseId)
            .limit(1);
          if (dupErr) {
            Swal.showValidationMessage(`ตรวจรหัสวิชาไม่สำเร็จ: ${dupErr.message}`);
            return false;
          }
          if (dup && dup.length > 0) {
            Swal.showValidationMessage("รหัสวิชานี้ถูกใช้กับวิชาอื่นแล้ว");
            return false;
          }
        }

        return {
          subject_code: subjectCode,
          subject,
          teacher: teacher || currentData.teacher,
          category,
          level: [level],
          image: image || currentData.image || FALLBACK_IMAGE,
          image_position: readImagePosition(),
          ...readDescriptionFields(),
        };
      },
    });

    // กดปุ่ม "ลบรายวิชา"
    if (result.isDenied) {
      const deleted = await confirmAndDeleteCourse({
        id: courseId,
        subject: currentData.subject,
        subject_code: currentData.subject_code,
      });
      if (deleted) return { deleted: true, id: courseId };
      return openEditCourseDialog(courseId); // ยกเลิกการลบ → กลับมาหน้าต่างแก้ไข
    }

    const formValues = result.value;
    if (!formValues) return null;

    Swal.showLoading();
    let { error: updateErr } = await supabase
      .from("courses")
      .update(formValues)
      .eq("id", courseId);

    // ถ้ายังไม่ได้เพิ่มคอลัมน์ image_position ในฐานข้อมูล ให้บันทึกส่วนอื่นไปก่อน
    if (updateErr && /image_position/i.test(updateErr.message || "")) {
      const { image_position, ...rest } = formValues; // eslint-disable-line no-unused-vars
      ({ error: updateErr } = await supabase.from("courses").update(rest).eq("id", courseId));
    }

    if (updateErr) throw updateErr;

    await Swal.fire({ icon: "success", title: "อัปเดตข้อมูลสำเร็จ!", timer: 1200, showConfirmButton: false });
    return formValues;
  } catch (err) {
    Swal.fire("เกิดข้อผิดพลาด", err.message, "error");
    return null;
  }
}