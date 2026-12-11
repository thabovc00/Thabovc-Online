import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import { getSlug } from "./departments/departmentList";
import { getDepartmentPath, getStoredMajor } from "./data/majors";
import { useOnlineCount } from "./onlinePresence";

const COLLEGE = "วิทยาลัยเทคโนโลยีวิชาชีพท่าบ่อ";

/* ระดับชั้น: ปวช. ปี 1-3 / ปวส. ปี 1-2 */
const LEVEL_INFO = {
  ปวช: { label: "ปวช.", full: "ประกาศนียบัตรวิชาชีพ", years: [1, 2, 3] },
  ปวส: { label: "ปวส.", full: "ประกาศนียบัตรวิชาชีพชั้นสูง", years: [1, 2] },
};

/* สาขาวิชาทั้งหมด 13 สาขา: levels = ระดับที่เปิดห้องเรียน (ปวช. 12 สาขา, ปวส. 13 สาขา รวมการจัดการธุรกิจค้าปลีก) */
const DEPARTMENTS = [
  { id: 1, name: "เทคโนโลยีธุรกิจดิจิทัล", short: "ดิจิทัล", levels: ["ปวช", "ปวส"], color: "#2388ed", light: "#eef7ff", desc: "เทคโนโลยีสารสนเทศ ธุรกิจออนไลน์ และการสร้างสื่อดิจิทัล" },
  { id: 2, name: "การบัญชี", short: "บัญชี", levels: ["ปวช", "ปวส"], color: "#0f766e", light: "#ecfdf8", desc: "หลักการบัญชี การเงิน ภาษี และโปรแกรมบัญชี" },
  { id: 3, name: "การตลาด", short: "ตลาด", levels: ["ปวช", "ปวส"], color: "#e11d48", light: "#fff1f4", desc: "การขาย การโฆษณา และการสื่อสารการตลาด" },
  { id: 4, name: "การจัดการธุรกิจสถานพยาบาล", short: "สถานพยาบาล", levels: ["ปวช", "ปวส"], color: "#0891b2", light: "#ecfbff", desc: "การบริหารงานและบริการในสถานพยาบาล" },
  { id: 5, name: "การโรงแรม", short: "โรงแรม", levels: ["ปวช", "ปวส"], color: "#9333ea", light: "#f8f1ff", desc: "งานบริการส่วนหน้า แม่บ้าน และงานบริการอาหารและเครื่องดื่ม" },
  { id: 6, name: "การท่องเที่ยว", short: "ท่องเที่ยว", levels: ["ปวช", "ปวส"], color: "#ea580c", light: "#fff4ec", desc: "การนำเที่ยว แหล่งท่องเที่ยว และการบริการนักท่องเที่ยว" },
  { id: 7, name: "โลจิสติกส์", short: "โลจิสติกส์", levels: ["ปวช", "ปวส"], color: "#4f46e5", light: "#f1f0ff", desc: "การขนส่ง คลังสินค้า และห่วงโซ่อุปทาน" },
  { id: 8, name: "อาหารและโภชนาการ", short: "อาหาร", levels: ["ปวช", "ปวส"], color: "#65a30d", light: "#f5fbe9", desc: "การประกอบอาหาร โภชนาการ และสุขอนามัยอาหาร" },
  { id: 9, name: "ช่างยนต์", short: "ช่างยนต์", levels: ["ปวช", "ปวส"], color: "#475569", light: "#f1f5f9", desc: "เครื่องยนต์ ระบบส่งกำลัง และงานบริการยานยนต์" },
  { id: 10, name: "ไฟฟ้า", short: "ไฟฟ้า", levels: ["ปวช", "ปวส"], color: "#d97706", light: "#fff9eb", desc: "ไฟฟ้ากำลัง การติดตั้งไฟฟ้า และการควบคุมมอเตอร์" },
  { id: 11, name: "อิเล็กทรอนิกส์", short: "อิเล็กฯ", levels: ["ปวช", "ปวส"], color: "#0ea5e9", light: "#effaff", desc: "วงจรอิเล็กทรอนิกส์ ระบบควบคุม และงานซ่อมบำรุง" },
  { id: 12, name: "สถาปัตยกรรม", short: "สถาปัตย์", levels: ["ปวช", "ปวส"], color: "#b45309", light: "#fff6ec", desc: "การเขียนแบบ ออกแบบอาคาร และงานโครงสร้าง" },
  { id: 13, name: "การจัดการธุรกิจค้าปลีก", short: "ค้าปลีก", levels: ["ปวส"], color: "#be185d", light: "#fff0f7", desc: "การบริหารร้านค้าปลีก การจัดการสินค้า และบริการลูกค้า" },
];

/* แตกเป็น "ห้องเรียน" รายระดับ: ปวช. 12 ห้อง ตามด้วย ปวส. 13 ห้อง (รวม 25 ห้อง) */
const ROOMS = ["ปวช", "ปวส"].flatMap((level) =>
  DEPARTMENTS.filter((d) => d.levels.includes(level)).map((d) => ({ ...d, level }))
);

const QUICK_LINKS = [
  { path: "/courses", title: "รายวิชาทั้งหมด", text: "เลือกตามระดับชั้นและสาขาวิชา", color: "#2388ed", light: "#eef7ff" },
  { path: "/exam-midterm", title: "สอบกลางภาค", text: "เลือกสาขาวิชาและระดับชั้นของท่าน", color: "#8b5cf6", light: "#f5f1ff" },
  { path: "/exam-final", title: "สอบปลายภาค", text: "เลือกสาขาวิชาและระดับชั้นของท่าน", color: "#f59e0b", light: "#fff8eb" },
];

const STEPS = [
  { title: "เลือกห้องเรียน", text: "เลือกสาขาวิชาและชั้นปีของท่านจากรายการห้องเรียนออนไลน์ด้านบน" },
  { title: "ศึกษาด้วยตนเอง", text: "เลือกบทเรียนที่ต้องการศึกษา ดาวน์โหลดใบงาน หรือดูวิดีโอประกอบการสอนได้ทันที" },
  { title: "ปรึกษาผู้สอน", text: "หากมีข้อสงสัย สามารถติดต่ออาจารย์ผู้สอนผ่านช่องทางที่ระบุไว้ท้ายบทเรียนนั้น" },
];

const TABS = [
  { key: "ปวช", label: "ปวช." },
  { key: "ปวส", label: "ปวส." },
];

export default function HomePage() {
  const navigate = useNavigate();
  const onlineCount = useOnlineCount(); // จำนวนผู้ใช้ที่ออนไลน์ตอนนี้

  // สถานะการเข้าสู่ระบบ (Login.jsx เก็บค่าเหล่านี้ไว้ใน localStorage)
  const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
  const userRole = localStorage.getItem("userRole") || "student";
  const myPath =
    userRole === "teacher"
      ? "/teacher-profile"
      : getDepartmentPath(getStoredMajor(), localStorage.getItem("userLevel"));
  const myLabel = userRole === "teacher" ? "หน้าโปรไฟล์ครู" : "ห้องเรียนของฉัน";

  const [tab, setTab] = useState("ปวช");
  const [keyword, setKeyword] = useState("");

  const countAll = ROOMS.length;
  const countVoc = ROOMS.filter((r) => r.level === "ปวช").length;
  const countHigh = ROOMS.filter((r) => r.level === "ปวส").length;

  const filtered = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    return ROOMS.filter((d) => {
      const matchTab = d.level === tab;
      const matchKey =
        !k ||
        d.name.toLowerCase().includes(k) ||
        d.short.toLowerCase().includes(k) ||
        d.desc.toLowerCase().includes(k);
      return matchTab && matchKey;
    });
  }, [tab, keyword]);

  const goClassroom = (room, year) => {
    const params = new URLSearchParams({ level: room.level });
    if (year) params.set("year", String(year));
    navigate(`/department/${getSlug(room.id)}?${params.toString()}`);
  };

  const scrollToRooms = () => {
    const el = document.getElementById("classrooms");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <Navbar />

      <div className="hp-root">
        {/* ================= HERO ================= */}
        <header className="hp-head">
          <div className="hp-circle hp-circle-one"></div>
          <div className="hp-circle hp-circle-two"></div>

          {/* ผู้ใช้ที่กำลังออนไลน์ตอนนี้ */}
          {onlineCount !== null && (
            <div className="hp-online" title="จำนวนผู้ที่กำลังใช้งานเว็บอยู่ตอนนี้">
              <span className="hp-online-dot" />
              ออนไลน์ {Math.max(onlineCount, 1)}
            </div>
          )}

          <div className="hp-wrap hp-hero-content">
            <div className="hp-brand">
              <img
                src="/images/logo.png"
                alt=""
                className="hp-brand-logo"
                onError={(e) => { e.currentTarget.style.display = "none"; }}
              />
              <span className="hp-college">{COLLEGE}</span>
            </div>

            <h1 className="hp-title">ห้องเรียนออนไลน์</h1>
            <p className="hp-slogan">เรียนรู้ได้ทุกที่ ทุกเวลา</p>

            <p className="hp-lead">
              ศูนย์รวมห้องเรียนออนไลน์ครบทุกสาขาวิชา
              <br className="hp-desktop" />
              เข้าถึงรายวิชา บทเรียน และการสอบได้ง่ายในที่เดียว
            </p>

            <div className="hp-hero-buttons">
              <button className="hp-primary-btn" onClick={scrollToRooms}>
                เลือกห้องเรียนของท่าน
              </button>

              {/* ล็อกอินแล้วให้ซ่อนปุ่มเข้าสู่ระบบ และแสดงทางลัดไปห้องเรียนของตัวเองแทน */}
              {isLoggedIn ? (
                <button className="hp-secondary-btn" onClick={() => navigate(myPath)}>
                  {myLabel}
                </button>
              ) : (
                <button className="hp-secondary-btn" onClick={() => navigate("/login")}>
                  เข้าสู่ระบบ
                </button>
              )}
            </div>

            {/* สรุปจำนวน */}
            <div className="hp-stats">
              <div className="hp-stat">
                <strong>{countAll}</strong>
                <span>ห้องเรียนทั้งหมด</span>
              </div>
              <div className="hp-stat">
                <strong>{countVoc}</strong>
                <span>สาขา ปวช.</span>
              </div>
              <div className="hp-stat">
                <strong>{countHigh}</strong>
                <span>สาขา ปวส.</span>
              </div>
              <div className="hp-stat">
                <strong>24</strong>
                <span>ชั่วโมง เรียนได้ทุกเวลา</span>
              </div>
            </div>
          </div>
        </header>

        {/* ================= CONTENT ================= */}
        <main className="hp-wrap">
          {/* ===== ห้องเรียนออนไลน์ทั้งหมด ===== */}
          <section id="classrooms" className="hp-rooms">
            <div className="hp-section-heading">
              <span className="hp-small-label">ONLINE CLASSROOMS</span>
              <h2>ห้องเรียนออนไลน์</h2>
              <p>เลือกสาขาวิชาและชั้นปีของท่านเพื่อเข้าสู่ห้องเรียน</p>
            </div>

            {/* แถบกรอง */}
            <div className="hp-toolbar">
              <div className="hp-tabs" role="tablist">
                {TABS.map((t) => {
                  const count = t.key === "ปวช" ? countVoc : countHigh;
                  return (
                    <button
                      key={t.key}
                      role="tab"
                      aria-selected={tab === t.key}
                      className={"hp-tab" + (tab === t.key ? " is-active" : "")}
                      onClick={() => setTab(t.key)}
                    >
                      {t.label}
                      <span className="hp-tab-count">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="hp-search">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="ค้นหาสาขาวิชา เช่น บัญชี ไฟฟ้า การโรงแรม"
                  aria-label="ค้นหาสาขาวิชา"
                />
                {keyword && (
                  <button className="hp-search-clear" onClick={() => setKeyword("")} aria-label="ล้างคำค้นหา">
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* ตารางห้องเรียน */}
            {filtered.length === 0 ? (
              <div className="hp-empty">
                <h3>ไม่พบสาขาวิชาที่ค้นหา</h3>
                <p>กรุณาลองใช้คำค้นอื่น หรือเปลี่ยนระดับชั้นที่ต้องการ</p>
              </div>
            ) : (
              <div className="hp-room-grid">
                {filtered.map((dept) => {
                  const lv = LEVEL_INFO[dept.level];
                  return (
                    <article
                      key={`${dept.id}-${dept.level}`}
                      className="hp-room-card"
                      style={{ "--c": dept.color, "--cl": dept.light }}
                    >
                      <div className="hp-room-top">
                        <div className="hp-room-no">{String(dept.id).padStart(2, "0")}</div>
                        <span className="hp-room-badge">{lv.label}</span>
                      </div>

                      <h3 className="hp-room-name">{dept.name}</h3>
                      <p className="hp-room-desc">{dept.desc}</p>

                      <div className="hp-room-meta">
                        <span className="hp-live-dot"></span>
                        ห้องเรียนออนไลน์ เปิดให้เข้าเรียน
                      </div>

                      <div className="hp-room-years">
                        <span className="hp-room-years-label">เลือกชั้นปี</span>
                        <div className="hp-year-list">
                          {lv.years.map((y) => (
                            <button
                              key={y}
                              className="hp-year-btn"
                              onClick={() => goClassroom(dept, y)}
                            >
                              {lv.label} ปี {y}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button className="hp-enter-btn" onClick={() => goClassroom(dept)}>
                        เข้าห้องเรียน
                        <span aria-hidden="true">→</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* ===== เริ่มต้นใช้งาน ===== */}
          <section className="hp-quick-section">
            <div className="hp-section-heading">
              <span className="hp-small-label">START HERE</span>
              <h2>เมนูใช้งานด่วน</h2>
              <p>เลือกสิ่งที่ต้องการได้จากเมนูด้านล่าง</p>
            </div>

            <div className="hp-card-grid">
              {QUICK_LINKS.map((link) => (
                <button
                  key={link.path}
                  className="hp-link-card"
                  onClick={() => navigate(link.path)}
                  style={{ "--card-color": link.color, "--card-light": link.light }}
                >
                  <div className="hp-card-circle" style={{ background: link.color }}>
                    <span></span>
                  </div>
                  <h3>{link.title}</h3>
                  <p>{link.text}</p>
                  <span className="hp-card-arrow" style={{ color: link.color }}>→</span>
                </button>
              ))}
            </div>
          </section>

          {/* ===== วิธีการใช้งาน ===== */}
          <section className="hp-section">
            <h2 className="hp-section-title">วิธีการใช้งาน</h2>
            <div className="hp-steps-grid">
              {STEPS.map((step, i) => (
                <div className="hp-step-card" key={step.title}>
                  <div
                    className="hp-step-no"
                    style={{ background: i === 0 ? "#2388ed" : i === 1 ? "#8b5cf6" : "#f59e0b" }}
                  >
                    {i + 1}
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ===== ระดับชั้น ===== */}
          <section className="hp-section">
            <h2 className="hp-section-title">ระดับชั้นที่เปิดให้ศึกษา</h2>
            <div className="hp-level-box">
              <div className="hp-level-item">
                <span className="hp-level-check">✓</span>
                <span>ประกาศนียบัตรวิชาชีพ (ปวช.) ชั้นปีที่ 1-3 จำนวน {countVoc} สาขาวิชา</span>
              </div>
              <div className="hp-level-item">
                <span className="hp-level-check">✓</span>
                <span>ประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.) ชั้นปีที่ 1-2 จำนวน {countHigh} สาขาวิชา</span>
              </div>
            </div>
          </section>

          {/* ===== ติดต่อ ===== */}
          <section className="hp-contact">
            <div className="hp-contact-circle">
              <span>+</span>
            </div>
            <div className="hp-contact-content">
              <span>ติดต่อสอบถาม</span>
              <h2>ต้องการความช่วยเหลือ?</h2>
              <p>หากไม่พบรายวิชาที่ต้องการ หรือพบปัญหาการใช้งาน กรุณาติดต่อห้องวิชาการ</p>
            </div>
          </section>
        </main>

        {/* ================= FOOTER ================= */}
        <footer className="hp-footer">
          <div className="hp-wrap hp-footer-inner">
            <div>
              <p className="hp-footer-name">{COLLEGE}</p>
              <p>ห้องเรียนออนไลน์</p>
            </div>
            <p>© 2026 Thabo Tech Online Learning</p>
          </div>
        </footer>
      </div>

      <style>{styles}</style>
    </>
  );
}

const styles = `
  @import url("https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap");

  * { box-sizing: border-box; }

  .hp-root {
    min-height: 100vh;
    font-family: "Noto Sans Thai", "Sarabun", sans-serif;
    color: #172033;
    background: #ffffff;
    line-height: 1.7;
    overflow: hidden;
  }

  .hp-root h1, .hp-root h2, .hp-root h3, .hp-root p { margin: 0; }
  .hp-root button { font-family: inherit; cursor: pointer; }

  .hp-wrap {
    width: min(1180px, calc(100% - 40px));
    margin: 0 auto;
  }

  /* ========== HERO ========== */
  .hp-head {
    position: relative;
    overflow: hidden;
    background:
      radial-gradient(circle at 15% 20%, rgba(255,255,255,.8), transparent 28%),
      radial-gradient(circle at 88% 20%, rgba(255,255,255,.65), transparent 25%),
      linear-gradient(135deg, #dff3ff 0%, #e6efff 48%, #f9edff 100%);
    border-bottom: 1px solid #dbeafe;
  }

  .hp-circle {
    position: absolute;
    border-radius: 50%;
    pointer-events: none;
  }
  .hp-circle-one {
    width: 320px; height: 320px;
    top: -140px; left: -90px;
    background: rgba(35,136,237,.10);
  }
  .hp-circle-two {
    width: 380px; height: 380px;
    bottom: -190px; right: -110px;
    background: rgba(139,92,246,.10);
  }

  .hp-hero-content {
    position: relative;
    z-index: 2;
    padding: 58px 0 52px;
    text-align: center;
  }

  .hp-brand {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18px;
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
  }
  .hp-brand-logo {
    width: 84px;
    height: 84px;
    flex: 0 0 auto;
    object-fit: contain;
    filter: drop-shadow(0 6px 14px rgba(23,63,120,.22));
  }
  .hp-college {
    color: #174581;
    font-size: clamp(24px, 3.8vw, 38px);
    font-weight: 800;
    line-height: 1.35;
  }

  .hp-root .hp-title {
    margin-top: 6px;
    padding-bottom: .08em;
    color: #1e5fae;
    background: linear-gradient(90deg, #1e5fae 0%, #4f46e5 55%, #7c3aed 100%);
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
    font-size: clamp(46px, 8.5vw, 84px);
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: -1px;
  }

  .hp-root .hp-slogan {
    margin-top: 2px;
    color: #365579;
    font-size: clamp(18px, 2.6vw, 26px);
    font-weight: 600;
  }

  /* ใช้ .hp-root นำหน้า เพื่อให้ชนะกฎ ".hp-root p { margin: 0 }" ไม่เช่นนั้น margin: auto จะไม่ทำงาน */
  .hp-root .hp-lead {
    max-width: 680px;
    margin: 14px auto 0;
    color: #49627d;
    font-size: 17px;
    line-height: 1.75;
  }

  .hp-hero-buttons {
    display: flex;
    justify-content: center;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 25px;
  }

  .hp-primary-btn,
  .hp-secondary-btn {
    min-width: 190px;
    padding: 12px 28px;
    border-radius: 12px;
    font-size: 15px;
    font-weight: 700;
    transition: transform .2s ease, box-shadow .2s ease, background .2s ease;
  }

  .hp-primary-btn {
    border: 1px solid #1e5fae;
    background: #1e5fae;
    color: #fff;
    box-shadow: 0 8px 20px rgba(30,95,174,.22);
  }
  .hp-primary-btn:hover {
    background: #174581;
    transform: translateY(-2px);
  }

  .hp-secondary-btn {
    border: 1px solid #b9d3ef;
    background: rgba(255,255,255,.85);
    color: #1e4f91;
  }
  .hp-secondary-btn:hover {
    background: #fff;
    transform: translateY(-2px);
  }

  /* ผู้ใช้ออนไลน์ตอนนี้ */
  .hp-online {
    position: absolute;
    top: 14px;
    right: 16px;
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 3px 11px;
    border-radius: 999px;
    background: rgba(255,255,255,.85);
    border: 1px solid rgba(255,255,255,.95);
    box-shadow: 0 4px 14px rgba(59,130,246,.10);
    color: #174581;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.6;
  }
  .hp-online-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #22c55e;
    animation: hpOnlinePulse 2s infinite;
  }
  @keyframes hpOnlinePulse {
    0%   { box-shadow: 0 0 0 0 rgba(34,197,94,.55); }
    70%  { box-shadow: 0 0 0 7px rgba(34,197,94,0); }
    100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); }
  }
  @media (max-width: 600px) {
    .hp-online { top: 5px; right: 8px; padding: 1px 9px; font-size: 10px; gap: 5px; }
    .hp-online-dot { width: 7px; height: 7px; }
  }

  /* สถิติ */
  .hp-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    max-width: 780px;
    margin: 34px auto 0;
  }
  .hp-stat {
    padding: 14px 10px;
    border-radius: 14px;
    background: rgba(255,255,255,.72);
    border: 1px solid rgba(255,255,255,.95);
    box-shadow: 0 6px 20px rgba(59,130,246,.07);
  }
  .hp-stat strong {
    display: block;
    color: #174581;
    font-size: 28px;
    font-weight: 800;
    line-height: 1.2;
  }
  .hp-stat span {
    color: #5b7390;
    font-size: 12px;
    font-weight: 600;
  }

  /* ========== SECTION HEADING ========== */
  .hp-section-heading {
    text-align: center;
    margin-bottom: 26px;
  }
  .hp-small-label {
    display: inline-block;
    margin-bottom: 4px;
    color: #2388ed;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 2px;
  }
  .hp-section-heading h2 {
    color: #174581;
    font-size: 30px;
    font-weight: 800;
  }
  .hp-section-heading p {
    margin-top: 4px;
    color: #60758e;
    font-size: 15px;
  }

  /* ========== CLASSROOMS ========== */
  .hp-rooms {
    padding: 52px 0 30px;
    scroll-margin-top: 70px;
  }

  .hp-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px;
    margin-bottom: 24px;
  }

  .hp-tabs {
    display: inline-flex;
    gap: 6px;
    padding: 5px;
    border-radius: 14px;
    background: #eef3f9;
    border: 1px solid #e0e8f1;
  }
  .hp-tab {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 18px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: #50688a;
    font-size: 14px;
    font-weight: 700;
    transition: background .2s ease, color .2s ease;
  }
  .hp-tab:hover { color: #174581; }
  .hp-tab.is-active {
    background: #1e5fae;
    color: #fff;
    box-shadow: 0 4px 12px rgba(30,95,174,.25);
  }
  .hp-tab-count {
    min-width: 22px;
    padding: 0 7px;
    border-radius: 999px;
    background: rgba(23,69,129,.10);
    font-size: 12px;
    line-height: 20px;
  }
  .hp-tab.is-active .hp-tab-count {
    background: rgba(255,255,255,.25);
  }

  .hp-search {
    position: relative;
    flex: 1 1 280px;
    max-width: 420px;
  }
  .hp-search input {
    width: 100%;
    padding: 11px 40px 11px 16px;
    border: 1px solid #cfdceb;
    border-radius: 12px;
    background: #fff;
    color: #172033;
    font-family: inherit;
    font-size: 14px;
    outline: none;
    transition: border-color .2s ease, box-shadow .2s ease;
  }
  .hp-search input:focus {
    border-color: #2388ed;
    box-shadow: 0 0 0 3px rgba(35,136,237,.15);
  }
  .hp-search-clear {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 50%;
    background: #eef3f9;
    color: #50688a;
    font-size: 12px;
  }
  .hp-search-clear:hover { background: #dce6f2; }

  .hp-room-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
  }

  .hp-room-card {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 22px 22px 20px;
    border-radius: 18px;
    background: #fff;
    border: 1px solid #e1e8f0;
    border-top: 4px solid var(--c);
    box-shadow: 0 6px 20px rgba(23,63,120,.05);
    transition: transform .22s ease, box-shadow .22s ease, border-color .22s ease;
  }
  .hp-room-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 16px 34px rgba(23,63,120,.12);
  }

  .hp-room-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }
  .hp-room-no {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    border-radius: 14px;
    background: var(--c);
    color: #fff;
    font-size: 17px;
    font-weight: 800;
  }
  .hp-room-badge {
    padding: 3px 14px;
    border-radius: 999px;
    background: var(--cl);
    color: var(--c);
    border: 1px solid var(--c);
    font-size: 12px;
    font-weight: 800;
  }

  .hp-room-name {
    color: #173f78;
    font-size: 18px;
    font-weight: 800;
    line-height: 1.45;
  }
  .hp-room-desc {
    margin-top: 4px;
    min-height: 46px;
    color: #60758e;
    font-size: 13px;
    line-height: 1.7;
  }

  .hp-room-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--cl);
    color: #36516e;
    font-size: 12px;
    font-weight: 600;
  }
  .hp-live-dot {
    width: 8px;
    height: 8px;
    flex: 0 0 8px;
    border-radius: 50%;
    background: #16a34a;
    box-shadow: 0 0 0 3px rgba(22,163,74,.18);
  }

  .hp-room-years { margin-top: 14px; }
  .hp-room-years-label {
    display: block;
    margin-bottom: 6px;
    color: #7a8ea6;
    font-size: 12px;
    font-weight: 700;
  }
  .hp-year-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .hp-year-btn {
    padding: 5px 13px;
    border-radius: 999px;
    border: 1px solid #d5e0ec;
    background: #fff;
    color: #36516e;
    font-size: 12px;
    font-weight: 700;
    transition: all .18s ease;
  }
  .hp-year-btn:hover {
    border-color: var(--c);
    background: var(--c);
    color: #fff;
  }

  .hp-enter-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-top: auto;
    padding: 11px 16px;
    border: 1px solid var(--c);
    border-radius: 12px;
    background: var(--cl);
    color: var(--c);
    font-size: 14px;
    font-weight: 800;
    transition: all .2s ease;
  }
  .hp-room-years + .hp-enter-btn { margin-top: 16px; }
  .hp-enter-btn:hover {
    background: var(--c);
    color: #fff;
  }
  .hp-enter-btn span { transition: transform .2s ease; }
  .hp-enter-btn:hover span { transform: translateX(4px); }

  .hp-empty {
    padding: 50px 20px;
    border-radius: 16px;
    background: #f6f9fc;
    border: 1px dashed #cfdceb;
    text-align: center;
  }
  .hp-empty h3 { color: #173f78; font-size: 18px; font-weight: 800; }
  .hp-empty p { margin-top: 4px; color: #60758e; font-size: 14px; }

  /* ========== QUICK LINKS ========== */
  .hp-quick-section { padding: 40px 0 20px; }

  .hp-card-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }

  .hp-link-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 170px;
    padding: 22px 20px 26px;
    border: 1px solid #e1e8f0;
    border-radius: 16px;
    background: var(--card-light);
    text-align: center;
    transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease;
  }
  .hp-link-card:hover {
    transform: translateY(-3px);
    border-color: var(--card-color);
    box-shadow: 0 12px 26px rgba(23,63,120,.10);
  }

  .hp-card-circle {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 50px;
    height: 50px;
    margin-bottom: 10px;
    border-radius: 50%;
  }
  .hp-card-circle span {
    display: block;
    width: 18px;
    height: 18px;
    border: 3px solid white;
    border-radius: 50%;
  }

  .hp-link-card h3 { color: #173f78; font-size: 19px; font-weight: 800; }
  .hp-link-card p { margin-top: 2px; color: #526b87; font-size: 13px; }

  .hp-card-arrow {
    position: absolute;
    right: 16px;
    bottom: 15px;
    font-size: 22px;
    font-weight: 700;
    transition: transform .2s ease;
  }
  .hp-link-card:hover .hp-card-arrow { transform: translateX(4px); }

  /* ========== GENERAL SECTION ========== */
  .hp-section {
    padding: 42px 0;
    border-top: 1px solid #e5eaf0;
  }
  .hp-root .hp-section-title {
    margin-bottom: 23px;
    color: #174581;
    text-align: center;
    font-size: 25px;
    font-weight: 800;
  }

  /* ========== STEPS ========== */
  .hp-steps-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0;
  }
  .hp-step-card {
    padding: 5px 30px;
    text-align: center;
    border-right: 1px solid #dfe6ee;
  }
  .hp-step-card:last-child { border-right: none; }

  .hp-step-no {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    margin: 0 auto 12px;
    border-radius: 50%;
    color: white;
    font-size: 18px;
    font-weight: 800;
  }
  .hp-step-card h3 { color: #214d86; font-size: 18px; font-weight: 800; }
  .hp-step-card p {
    max-width: 280px;
    margin: 5px auto 0;
    color: #60758e;
    font-size: 13px;
    line-height: 1.7;
  }

  /* ========== LEVEL ========== */
  .hp-level-box {
    max-width: 700px;
    margin: 0 auto;
    padding: 20px 25px;
    border-radius: 16px;
    background: linear-gradient(135deg, #eff7ff, #f5f1ff);
    border: 1px solid #dcecff;
  }
  .hp-level-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 0;
    color: #36516e;
    font-size: 15px;
  }
  .hp-level-check {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    flex: 0 0 20px;
    border-radius: 50%;
    background: #2388ed;
    color: white;
    font-size: 12px;
    font-weight: 800;
  }

  /* ========== CONTACT ========== */
  .hp-contact {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18px;
    max-width: 820px;
    margin: 10px auto 48px;
    padding: 23px 28px;
    border-radius: 17px;
    background: linear-gradient(135deg, #eef9ff, #eefbf7);
    border: 1px solid #d8eef0;
    text-align: center;
  }
  .hp-contact-circle {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 50px;
    height: 50px;
    flex: 0 0 50px;
    border-radius: 50%;
    background: #22a897;
    color: white;
    font-size: 26px;
  }
  .hp-contact-content { text-align: left; }
  .hp-contact-content > span { color: #548078; font-size: 12px; }
  .hp-contact h2 { color: #215a55; font-size: 20px; font-weight: 800; }
  .hp-contact p { margin-top: 2px; color: #647d7b; font-size: 13px; }

  /* ========== FOOTER ========== */
  .hp-footer {
    padding: 25px 0;
    background: #173f78;
    color: #c7d8ed;
  }
  .hp-footer-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    font-size: 13px;
  }
  .hp-footer-name { color: white; font-weight: 700; }

  /* ========== LAPTOP ========== */
  @media (max-width: 1020px) {
    .hp-room-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  /* ========== TABLET ========== */
  @media (max-width: 850px) {
    .hp-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }

    .hp-card-grid { grid-template-columns: 1fr; }
    .hp-link-card { min-height: 155px; }

    .hp-steps-grid { grid-template-columns: 1fr; gap: 20px; }
    .hp-step-card {
      padding: 18px 20px;
      border-right: none;
      border-bottom: 1px solid #e5eaf0;
    }
    .hp-step-card:last-child { border-bottom: none; }
  }

  /* ========== MOBILE ========== */
  @media (max-width: 600px) {
    .hp-wrap { width: calc(100% - 28px); }

    .hp-hero-content { padding: 40px 0 40px; }
    .hp-brand { flex-direction: column; gap: 10px; text-align: center; }
    .hp-brand-logo { width: 68px; height: 68px; }
    .hp-college { font-size: 22px; }
    .hp-root .hp-title { font-size: clamp(38px, 12vw, 52px); }
    .hp-root .hp-lead { font-size: 14px; line-height: 1.8; }
    .hp-desktop { display: none; }

    .hp-hero-buttons {
      display: grid;
      grid-template-columns: 1fr;
      width: 100%;
      max-width: 330px;
      margin-left: auto;
      margin-right: auto;
    }
    .hp-primary-btn, .hp-secondary-btn { width: 100%; }

    .hp-stats { margin-top: 26px; gap: 10px; }
    .hp-stat strong { font-size: 24px; }

    .hp-rooms { padding-top: 38px; }
    .hp-section-heading h2 { font-size: 25px; }
    .hp-section-heading p { font-size: 13px; }

    .hp-toolbar { flex-direction: column; align-items: stretch; }
    .hp-tabs { display: flex; }
    .hp-tab { flex: 1; justify-content: center; padding: 8px 10px; }
    .hp-search { max-width: none; flex: none; }

    .hp-room-grid { grid-template-columns: 1fr; gap: 16px; }
    .hp-room-desc { min-height: 0; }

    .hp-quick-section { padding-top: 30px; }
    .hp-section { padding: 35px 0; }
    .hp-root .hp-section-title { font-size: 22px; }
    .hp-link-card { min-height: 165px; }

    .hp-contact {
      flex-direction: column;
      padding: 25px 18px;
      text-align: center;
    }
    .hp-contact-content { text-align: center; }
    .hp-contact p { font-size: 12px; }

    .hp-footer-inner { flex-direction: column; text-align: center; }
  }

  /* ========== RESPONSIVE REFINEMENT ========== */
  .hp-root button:focus-visible,
  .hp-root input:focus-visible {
    outline: 3px solid rgba(35,136,237,.35);
    outline-offset: 2px;
  }

  @media (max-width: 850px) {
    .hp-wrap { width: min(100% - 32px, 720px); }
    .hp-hero-content { padding: 38px 0 34px; }
    .hp-room-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .hp-room-card { padding: 18px; }
    .hp-card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .hp-link-card { min-height: 140px; padding: 16px 10px 22px; }
    .hp-link-card h3 { font-size: 16px; }
    .hp-link-card p { font-size: 12px; }
    .hp-steps-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .hp-step-card { padding: 8px 12px; border: 0; }
  }

  @media (max-width: 600px) {
    .hp-wrap { width: calc(100% - 28px); }

    /* Hero: ลดพื้นที่ส่วนหัวและจัดโลโก้แนวนอน */
    .hp-hero-content { padding: 22px 0 22px; }
    .hp-brand { flex-direction: row; justify-content: center; gap: 10px; }
    .hp-brand-logo { width: 48px; height: 48px; }
    .hp-college { max-width: 245px; font-size: 15px; line-height: 1.4; text-align: left; }
    .hp-root .hp-title { margin-top: 12px; font-size: clamp(34px, 10vw, 44px); line-height: 1.2; }
    .hp-root .hp-slogan { margin-top: 4px; font-size: 16px; }
    .hp-root .hp-lead { max-width: 340px; margin-top: 7px; font-size: 12px; line-height: 1.55; }
    .hp-desktop { display: none; }

    .hp-hero-buttons {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      width: 100%;
      max-width: 390px;
      margin: 15px auto 0;
    }
    .hp-primary-btn, .hp-secondary-btn {
      min-width: 0;
      width: 100%;
      padding: 10px 8px;
      border-radius: 10px;
      font-size: 12px;
    }

    /* ตัวเลขสรุปอยู่แถวเดียว ประหยัดพื้นที่หน้าจอ */
    .hp-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin-top: 15px; }
    .hp-stat { padding: 9px 3px; border-radius: 10px; }
    .hp-stat strong { font-size: 20px; }
    .hp-stat span { display: block; font-size: 9px; line-height: 1.35; }

    .hp-rooms { padding: 28px 0 16px; scroll-margin-top: 58px; }
    .hp-section-heading { margin-bottom: 16px; }
    .hp-small-label { font-size: 9px; letter-spacing: 1.5px; }
    .hp-section-heading h2 { font-size: 21px; line-height: 1.35; }
    .hp-section-heading p { margin-top: 3px; font-size: 11px; }

    /* ตัวกรองและค้นหาเรียงในแนวตั้ง กดง่าย */
    .hp-toolbar { flex-direction: column; align-items: stretch; gap: 9px; margin-bottom: 14px; }
    .hp-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 11px; }
    .hp-tab { flex: 1; justify-content: center; gap: 5px; padding: 8px 5px; font-size: 12px; }
    .hp-tab-count { min-width: 18px; padding: 0 5px; font-size: 10px; line-height: 18px; }
    .hp-search { max-width: none; flex: none; }
    .hp-search input { padding: 10px 38px 10px 12px; border-radius: 10px; font-size: 12px; }

    /* การ์ดห้องเรียนแบบกระชับ แต่ยังเลือกชั้นปีได้ชัดเจน */
    .hp-room-grid { grid-template-columns: 1fr; gap: 10px; }
    .hp-room-card { padding: 13px 14px; border-top-width: 3px; border-radius: 13px; }
    .hp-room-top { margin-bottom: 7px; }
    .hp-room-no { width: 32px; height: 32px; border-radius: 9px; font-size: 12px; }
    .hp-room-badge { padding: 2px 10px; font-size: 10px; }
    .hp-room-name { font-size: 15px; line-height: 1.4; }
    .hp-room-desc { min-height: 0; margin-top: 2px; font-size: 11px; line-height: 1.5; }
    .hp-room-meta { display: none; }
    .hp-room-years { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
    .hp-room-years-label { margin: 0; font-size: 10px; }
    .hp-year-list { gap: 5px; }
    .hp-year-btn { padding: 5px 9px; font-size: 10px; }
    .hp-enter-btn { margin-top: 9px; padding: 8px 12px; border-radius: 9px; font-size: 12px; }
    .hp-room-years + .hp-enter-btn { margin-top: 9px; }
    .hp-empty { padding: 30px 14px; }
    .hp-empty h3 { font-size: 15px; }
    .hp-empty p { font-size: 11px; }

    /* เมนูด่วนเป็น 3 ช่องแนวนอน */
    .hp-quick-section { padding: 22px 0 10px; }
    .hp-card-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
    .hp-link-card { min-height: 112px; padding: 12px 5px 18px; border-radius: 12px; }
    .hp-card-circle { width: 34px; height: 34px; margin-bottom: 7px; }
    .hp-card-circle span { width: 13px; height: 13px; border-width: 2px; }
    .hp-link-card h3 { font-size: 11px; line-height: 1.4; }
    .hp-link-card p { margin-top: 3px; font-size: 9px; line-height: 1.35; }
    .hp-card-arrow { right: 8px; bottom: 5px; font-size: 16px; }

    .hp-section { padding: 25px 0; }
    .hp-root .hp-section-title { margin-bottom: 14px; font-size: 19px; }
    .hp-steps-grid { grid-template-columns: 1fr; gap: 8px; }
    .hp-step-card { display: grid; grid-template-columns: 34px 1fr; column-gap: 10px; padding: 8px 4px; text-align: left; }
    .hp-step-no { grid-row: span 2; width: 30px; height: 30px; margin: 0; font-size: 13px; }
    .hp-step-card h3 { align-self: end; font-size: 13px; }
    .hp-step-card p { max-width: none; margin: 1px 0 0; font-size: 11px; line-height: 1.5; }

    .hp-level-box { padding: 12px 13px; border-radius: 12px; }
    .hp-level-item { align-items: flex-start; gap: 8px; padding: 5px 0; font-size: 11px; line-height: 1.55; }
    .hp-level-check { width: 17px; height: 17px; flex-basis: 17px; font-size: 10px; }

    .hp-contact { flex-direction: row; justify-content: flex-start; gap: 10px; margin: 4px auto 25px; padding: 14px; border-radius: 12px; text-align: left; }
    .hp-contact-circle { width: 36px; height: 36px; flex-basis: 36px; font-size: 19px; }
    .hp-contact-content { text-align: left; }
    .hp-contact-content > span { font-size: 10px; }
    .hp-contact h2 { font-size: 14px; }
    .hp-contact p { margin-top: 2px; font-size: 10px; line-height: 1.45; }

    .hp-footer { padding: 16px 0; }
    .hp-footer-inner { flex-direction: column; gap: 5px; text-align: center; font-size: 10px; }
  }

  @media (max-width: 360px) {
    .hp-college { max-width: 205px; font-size: 13px; }
    .hp-root .hp-title { font-size: 32px; }
    .hp-stat strong { font-size: 18px; }
    .hp-stat span { font-size: 8px; }
    .hp-year-btn { padding: 5px 7px; }
    .hp-link-card h3 { font-size: 10px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .hp-root *, .hp-root *::before, .hp-root *::after {
      scroll-behavior: auto !important;
      transition-duration: .01ms !important;
      animation-duration: .01ms !important;
    }
  }

`;