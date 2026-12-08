import { useState, useEffect } from "react";

// วางไฟล์โลโก้ไว้ที่ public/logo.png (หรือแก้ path ตรงนี้)
const LOGO_SRC = "/logo.png";
const MAX = 10;
const CATALOG_KEY = "regCatalog";

const emptyRow = () => ({ code: "", name: "", t: "", p: "", n: "" });

const readCatalog = () => {
  try {
    return JSON.parse(localStorage.getItem(CATALOG_KEY) || "{}");
  } catch {
    return {};
  }
};

const hrs = (r) =>
  r.t || r.p || r.n ? `${r.t || 0}-${r.p || 0}-${r.n || 0}` : "";

function Sheet({ label, s, rows, total }) {
  const cell = (i) => {
    const r = rows[i];
    const has = r && (r.code || r.name);
    return (
      <>
        <td>{i + 1}</td>
        <td>{has ? r.code : ""}</td>
        <td>{has ? r.name : ""}</td>
        <td>{has ? hrs(r) : ""}</td>
      </>
    );
  };
  const body = [];
  for (let k = 0; k < 6; k++) {
    let right;
    if (k < 4) right = cell(k + 6);
    else if (k === 4)
      right = (
        <>
          <td></td><td></td><td></td><td></td>
        </>
      );
    else
      right = (
        <>
          <td></td>
          <td colSpan={2}><b>รวม</b></td>
          <td><b>{total}</b></td>
        </>
      );
    body.push(<tr key={k}>{cell(k)}{right}</tr>);
  }
  const line = (w) => <i style={{ display: "inline-block", width: w, borderBottom: "1.2px dotted #000" }} />;
  return (
    <div className="rf-sheet">
      <div className="rf-box">{label}</div>
      <div className="rf-head">
        <img src={LOGO_SRC} alt="" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
        <div className="rf-t">
          <span>วิทยาลัยเทคโนโลยีชีพท่าบ่อ</span>
          <b>ใบลงทะเบียนเรียน</b>
          <span>ภาคเรียนที่ {s.sem} &nbsp; ปีการศึกษา {s.year}</span>
        </div>
      </div>
      <div className="rf-info">
        <span>รหัสประจำตัว</span>
        <span className="rf-dot" style={{ flex: 0.55 }}>{s.sid}</span>
        <span>ชื่อ-สกุล</span>
        <span className="rf-dot" style={{ flex: 2 }}>{s.sname}</span>
        <span>{s.cls}</span>
      </div>
      <table className="rf-reg">
        <colgroup>
          <col style={{ width: "5%" }} /><col style={{ width: "13%" }} /><col style={{ width: "26%" }} /><col style={{ width: "8%" }} />
          <col style={{ width: "5%" }} /><col style={{ width: "13%" }} /><col style={{ width: "22%" }} /><col style={{ width: "8%" }} />
        </colgroup>
        <thead>
          <tr>
            <th>ที่</th><th>รหัสวิชา</th><th>ชื่อวิชา</th><th>ท-ป-น</th>
            <th>ที่</th><th>รหัสวิชา</th><th>ชื่อวิชา</th><th>ท-ป-น</th>
          </tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
      <div className="rf-sig">
        <div>ลงชื่อ{line("38mm")}นักเรียน</div>
        <div>ลงชื่อ{line("38mm")}ที่ปรึกษา</div>
        <div>ลงชื่อ{line("38mm")}งานทะเบียน</div>
      </div>
      <div className="rf-sig" style={{ marginTop: "2mm" }}>
        <div>({line("42mm")})</div>
        <div>({line("42mm")})</div>
        <div>({line("42mm")})</div>
      </div>
    </div>
  );
}

export default function RegistrationFormPage() {
  const [s, setS] = useState({
    sem: "2",
    year: "2568",
    cls: "",
    sid: "",
    sname: "",
  });
  const [rows, setRows] = useState(Array.from({ length: MAX }, emptyRow));
  const [catalog, setCatalog] = useState(readCatalog);

  // ดึงชื่อ / ระดับชั้น / สาขา จากข้อมูลที่เก็บตอนล็อกอิน
  useEffect(() => {
    const name = localStorage.getItem("userName") || localStorage.getItem("username") || "";
    const major = localStorage.getItem("userMajor") || "";
    const level = localStorage.getItem("userLevel") || "";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setS((p) => ({ ...p, sname: name, cls: `${level} ${major}`.trim() }));
  }, []);

  const setField = (k, v) => setS((p) => ({ ...p, [k]: v }));

  const setCellValue = (i, k, v) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));

  // เมื่อออกจากช่องรหัสวิชา: ถ้าเคยกรอกแล้ว เติมข้อมูลให้ / ถ้ากรอกครบ จำไว้
  const commitRow = (i) => {
    const r = rows[i];
    const code = r.code.trim();
    if (!code) return;
    if (!r.name && catalog[code]) {
      const c = catalog[code];
      setRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, name: c.name, t: c.t, p: c.p, n: c.n } : x)));
      return;
    }
    if (r.name.trim()) {
      const next = { ...catalog, [code]: { name: r.name, t: r.t, p: r.p, n: r.n } };
      setCatalog(next);
      try {
        localStorage.setItem(CATALOG_KEY, JSON.stringify(next));
      // eslint-disable-next-line no-empty
      } catch {}
    }
  };

  const filled = rows.filter((r) => r.code || r.name);
  const sum = (k) => filled.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const total = filled.length ? `${sum("t")}-${sum("p")}-${sum("n")}` : "";

  return (
    <div className="rf-app">
      <style>{css}</style>

      <div className="rf-noprint">
        <div className="rf-card">
          <h1>ใบลงทะเบียนเรียน</h1>
          <div className="rf-row">
            <label className="g1">ภาคเรียนที่<input value={s.sem} onChange={(e) => setField("sem", e.target.value)} /></label>
            <label className="g1">ปีการศึกษา<input value={s.year} onChange={(e) => setField("year", e.target.value)} /></label>
            <label className="g2">ระดับชั้น / สาขา<input value={s.cls} onChange={(e) => setField("cls", e.target.value)} /></label>
          </div>
          <div className="rf-row" style={{ marginTop: 10 }}>
            <label className="g1">รหัสประจำตัว (ว่าง = เส้นประให้เขียนเอง)<input value={s.sid} onChange={(e) => setField("sid", e.target.value)} /></label>
            <label className="g2">ชื่อ-สกุล (ว่าง = เส้นประให้เขียนเอง)<input value={s.sname} onChange={(e) => setField("sname", e.target.value)} /></label>
          </div>
        </div>

        <div className="rf-card">
          <h1>รายวิชา (สูงสุด {MAX} วิชา)</h1>
          <table className="rf-in">
            <thead>
              <tr><th></th><th>รหัสวิชา</th><th>ชื่อวิชา</th><th>ท</th><th>ป</th><th>น</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>
                    <input list="rf-codes" style={{ width: 120 }} value={r.code}
                      onChange={(e) => setCellValue(i, "code", e.target.value)} onBlur={() => commitRow(i)} />
                  </td>
                  <td>
                    <input style={{ width: "100%" }} value={r.name}
                      onChange={(e) => setCellValue(i, "name", e.target.value)} onBlur={() => commitRow(i)} />
                  </td>
                  {["t", "p", "n"].map((k) => (
                    <td key={k}>
                      <input className="rf-n" inputMode="numeric" value={r[k]}
                        onChange={(e) => setCellValue(i, k, e.target.value)} onBlur={() => commitRow(i)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="rf-codes">
            {Object.keys(catalog).sort().map((c) => (
              <option key={c} value={c}>{catalog[c].name}</option>
            ))}
          </datalist>
          <div className="rf-hint">พิมพ์รหัสวิชาที่เคยกรอกแล้ว ระบบจะเติมชื่อวิชาและ ท-ป-น ให้อัตโนมัติ · ผลรวมคิดให้เอง</div>
          <div className="rf-btns">
            <button className="pri" onClick={() => window.print()}>พิมพ์ / บันทึกเป็น PDF</button>
            <button onClick={() => setRows(Array.from({ length: MAX }, emptyRow))}>ล้างรายวิชา</button>
          </div>
          <div className="rf-hint">ในหน้าต่างพิมพ์ เลือก "บันทึกเป็น PDF" · A4 แนวนอน · ระยะขอบ: ไม่มี · ปิด "ส่วนหัวและส่วนท้าย"</div>
        </div>
      </div>

      <div className="rf-prev">
        <div className="rf-zoom">
          <Sheet label="ส่วนที่ 1 เก็บที่งานทะเบียน" s={s} rows={rows} total={total} />
          <Sheet label="ส่วนที่ 2 เก็บที่นักเรียน" s={s} rows={rows} total={total} />
        </div>
      </div>
    </div>
  );
}

const css = `
.rf-app{max-width:1100px;margin:0 auto;padding:16px;font-family:"Sarabun","TH Sarabun New",Tahoma,sans-serif;font-size:16px;color:#111827;background:#f3f4f6;min-height:100vh}
.rf-app *{box-sizing:border-box}
.rf-card{background:#fff;border:1px solid #d1d5db;border-radius:10px;padding:14px;margin-bottom:14px}
.rf-card h1{font-size:20px;margin:0 0 10px}
.rf-row{display:flex;flex-wrap:wrap;gap:10px}
.rf-app label{display:flex;flex-direction:column;font-size:13px;color:#6b7280;gap:3px}
.rf-app label.g1{flex:1 1 120px}.rf-app label.g2{flex:2 1 260px}
.rf-app input{font:inherit;color:#111827;padding:6px 8px;border:1px solid #d1d5db;border-radius:6px;background:#fff;min-width:0}
.rf-in{width:100%;border-collapse:collapse}
.rf-in th{font-size:13px;color:#6b7280;text-align:left;padding:4px}
.rf-in td{padding:3px}
.rf-in td:first-child{width:28px;text-align:center;color:#6b7280}
.rf-n{width:56px;text-align:center}
.rf-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.rf-btns button{font:inherit;padding:9px 16px;border-radius:8px;border:1px solid #d1d5db;background:#fff;cursor:pointer}
.rf-btns button.pri{background:#1e3a5f;color:#fff;border-color:#1e3a5f;font-weight:700}
.rf-hint{font-size:13px;color:#6b7280;margin-top:8px}
.rf-prev{overflow-x:auto}
.rf-zoom{zoom:.62}
.rf-sheet{background:#fff;width:297mm;height:210mm;padding:11mm 14mm;margin:0 0 14px;position:relative;box-shadow:0 1px 4px rgba(0,0,0,.2);color:#000;font-size:14pt;line-height:1.25;overflow:hidden}
.rf-box{position:absolute;top:9mm;right:14mm;border:1px solid #000;padding:2mm 7mm;font-size:14pt}
.rf-head{display:flex;align-items:center;gap:4mm;margin-top:14mm;padding-left:2mm}
.rf-head img{width:23mm;height:23mm;object-fit:contain}
.rf-t{flex:1;display:flex;justify-content:center;gap:12mm;font-size:15pt}
.rf-info{margin:9mm 0 5mm;display:flex;align-items:baseline;gap:2mm;font-size:12pt;padding-left:12mm}
.rf-dot{flex:1;border-bottom:1.2px dotted #000;height:1em;text-align:center;font-size:12pt;line-height:1.1}
.rf-reg{width:100%;border-collapse:collapse;table-layout:fixed;font-size:13pt}
.rf-reg th,.rf-reg td{border:1px solid #000;padding:1.2mm 1.5mm;text-align:center;height:9.6mm;vertical-align:middle;overflow:hidden}
.rf-reg th{font-weight:400}
.rf-sig{display:flex;justify-content:space-between;margin-top:17mm;font-size:12pt;padding:0 4mm}
.rf-sig>div{text-align:center;flex:1}
@media print{
 @page{size:A4 landscape;margin:0}
 body{background:#fff}
 .rf-app{padding:0;max-width:none;background:#fff;min-height:0}
 .rf-noprint{display:none!important}
 .rf-prev{overflow:visible}
 .rf-zoom{zoom:1}
 .rf-sheet{margin:0;box-shadow:none;page-break-after:always;break-after:page}
 .rf-sheet:last-child{page-break-after:auto;break-after:auto}
 *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;