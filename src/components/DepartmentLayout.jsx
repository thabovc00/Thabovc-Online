import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "./Navbar";
import { DEPARTMENT_LIST } from "../departments/departmentList";

const COLLEGE = "วิทยาลัยเทคโนโลยีวิชาชีพท่าบ่อ";

const LEVEL_INFO = {
  ปวช: { label: "ปวช.", full: "ประกาศนียบัตรวิชาชีพ", years: [1, 2, 3], duration: "3 ปี" },
  ปวส: { label: "ปวส.", full: "ประกาศนียบัตรวิชาชีพชั้นสูง", years: [1, 2], duration: "2 ปี" },
};

// ข้อความการศึกษาต่อสำหรับระดับ ปวส.
const HIGH_FURTHER =
  "ศึกษาต่อระดับปริญญาตรีในสาขาที่เกี่ยวข้อง หรือทำงานและสะสมประสบการณ์เพื่อก้าวสู่ตำแหน่งหัวหน้างานและผู้ประกอบการ";

const CLASSROOM_FEATURES = [
  { title: "เอกสารประกอบการเรียน", text: "อ่านเนื้อหาบทเรียนได้ทุกที่ ทุกเวลา" },
  { title: "ใบงานและแบบฝึกหัด", text: "ดาวน์โหลดไปฝึกปฏิบัติด้วยตนเอง" },
  { title: "วิดีโอประกอบการสอน", text: "ดูซ้ำได้จนกว่าจะเข้าใจ" },
  { title: "ปรึกษาผู้สอน", text: "ติดต่ออาจารย์ผ่านช่องทางท้ายบทเรียน" },
];

/**
 * หน้าห้องเรียนออนไลน์ของแต่ละสาขา
 * ข้อมูลของแต่ละสาขาส่งเข้ามาทาง props `data`
 * (ดูตัวอย่างโครงสร้างข้อมูลในไฟล์ src/departments/*.jsx)
 */
export default function DepartmentLayout({ data }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // ระดับที่สาขานี้เปิดห้องเรียน (ปวช. และ/หรือ ปวส.) ดูจาก departmentList.js
  const offered = DEPARTMENT_LIST.find((d) => d.slug === data.slug)?.levels || [data.level];

  const levelParam = searchParams.get("level");
  const yearParam = Number(searchParams.get("year"));
  const startLevel = offered.includes(levelParam) ? levelParam : offered[0];

  const [level, setLevel] = useState(startLevel);
  const lv = LEVEL_INFO[level];
  const [year, setYear] = useState(LEVEL_INFO[startLevel].years.includes(yearParam) ? yearParam : 1);

  // เมื่อลิงก์เปลี่ยน (เช่น กดจากหน้าแรกอีกครั้ง) ให้ปรับระดับและชั้นปีตาม
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLevel(startLevel);
    setYear(LEVEL_INFO[startLevel].years.includes(yearParam) ? yearParam : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelParam, yearParam, data.slug]);

  const changeLevel = (next) => {
    setLevel(next);
    setYear(1);
  };

  // หัวข้อที่ศึกษา: ถ้าไฟล์สาขามี topicsByYear[ระดับ][ชั้นปี] จะใช้ของชั้นปีนั้น
  // ถ้าไม่มี จะใช้ topics รวมของสาขาตามเดิม
  const byYear = data.topicsByYear?.[level]?.[year];
  const hasYearTopics = Array.isArray(byYear) && byYear.length > 0;
  const yearTopics = hasYearTopics ? byYear : data.topics;

  const goCourses = (y) => {
    const params = new URLSearchParams({ level, major: data.name });
    if (y) params.set("year", String(y));
    navigate(`/courses?${params.toString()}`, {
      state: { level, major: data.name, year: y || null },
    });
  };

  const others = DEPARTMENT_LIST.filter((d) => d.slug !== data.slug);

  return (
    <>
      <Navbar />

      <div className="dp-root" style={{ "--c": data.color, "--cl": data.light }}>
        {/* ================= HERO ================= */}
        <header className="dp-hero">
          <div className="dp-wrap dp-hero-inner">
            <button className="dp-back" onClick={() => navigate("/")}>
              ← กลับหน้าแรก
            </button>

            <div className="dp-hero-badges">
              <span className="dp-badge">{lv.label}</span>
              <span className="dp-live">
                <i className="dp-live-dot"></i>
                ห้องเรียนออนไลน์ เปิดให้เข้าเรียน
              </span>
            </div>

            <h1 className="dp-title">สาขา{data.name}</h1>
            {data.nameEn && <p className="dp-title-en">{data.nameEn}</p>}
            <p className="dp-tagline">{data.tagline}</p>

            {offered.length > 1 && (
              <div className="dp-level-switch" role="tablist" aria-label="เลือกระดับการศึกษา">
                {offered.map((l) => (
                  <button
                    key={l}
                    role="tab"
                    aria-selected={level === l}
                    className={"dp-level-btn" + (level === l ? " is-active" : "")}
                    onClick={() => changeLevel(l)}
                  >
                    {LEVEL_INFO[l].label}
                    <small>{LEVEL_INFO[l].full}</small>
                  </button>
                ))}
              </div>
            )}

            <div className="dp-hero-buttons">
              <button className="dp-primary-btn" onClick={() => goCourses(year)}>
                เข้าสู่รายวิชาของสาขา
              </button>
              <a className="dp-secondary-btn" href="#dp-classroom">
                ดูห้องเรียนตามชั้นปี
              </a>
            </div>
          </div>
        </header>

        {/* แถบลิงก์ลัดภายในหน้า */}
        <nav className="dp-subnav" aria-label="ส่วนต่าง ๆ ในหน้านี้">
          <div className="dp-wrap dp-subnav-inner">
            <a href="#dp-about">แนะนำสาขา</a>
            <a href="#dp-learn">สิ่งที่จะได้เรียนรู้</a>
            <a href="#dp-classroom">ห้องเรียนออนไลน์</a>
            <a href="#dp-skills">ทักษะที่ได้รับ</a>
            <a href="#dp-careers">แนวทางประกอบอาชีพ</a>
          </div>
        </nav>

        <main className="dp-wrap dp-main">
          {/* ===== แนะนำสาขา ===== */}
          <section id="dp-about" className="dp-section">
            <h2 className="dp-h2">แนะนำสาขาวิชา{data.name}</h2>
            <div className="dp-about-grid">
              <div className="dp-about-text">
                {data.intro.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
                {level === "ปวส" && offered.includes("ปวช") && (
                  <p>
                    ในระดับ ปวส. ผู้เรียนจะต่อยอดจากพื้นฐานระดับ ปวช. ศึกษาเนื้อหาเชิงลึกมากขึ้น
                    และฝึกการวิเคราะห์ การวางแผน และการบริหารงานในสาขานี้ ใช้เวลาเรียน 2 ปี
                  </p>
                )}
              </div>

              <aside className="dp-facts">
                <h3>ข้อมูลโดยสรุป</h3>
                <dl>
                  <div>
                    <dt>ระดับ</dt>
                    <dd>{lv.full} ({lv.label})</dd>
                  </div>
                  <div>
                    <dt>ระยะเวลาเรียน</dt>
                    <dd>{lv.duration} (ชั้นปีที่ 1-{lv.years.length})</dd>
                  </div>
                  <div>
                    <dt>รูปแบบ</dt>
                    <dd>ห้องเรียนออนไลน์ เรียนรู้ด้วยตนเอง</dd>
                  </div>
                  <div>
                    <dt>หน่วยงาน</dt>
                    <dd>{COLLEGE}</dd>
                  </div>
                </dl>
              </aside>
            </div>
          </section>

          {/* ===== สิ่งที่จะได้เรียนรู้ ===== */}
          <section id="dp-learn" className="dp-section">
            <h2 className="dp-h2">สิ่งที่จะได้เรียนรู้ในสาขานี้</h2>
            <div className="dp-learn-grid">
              {data.learn.map((item) => (
                <div className="dp-learn-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ===== ห้องเรียนออนไลน์ ===== */}
          <section id="dp-classroom" className="dp-section">
            <h2 className="dp-h2">ห้องเรียนออนไลน์ สาขา{data.name}</h2>
            <p className="dp-sub">เลือกชั้นปีของท่านเพื่อเข้าสู่รายวิชาในห้องเรียน</p>

            <div className="dp-room">
              <div className="dp-room-tabs" role="tablist">
                {lv.years.map((y) => (
                  <button
                    key={y}
                    role="tab"
                    aria-selected={year === y}
                    className={"dp-room-tab" + (year === y ? " is-active" : "")}
                    onClick={() => setYear(y)}
                  >
                    {lv.label} ปีที่ {y}
                  </button>
                ))}
              </div>

              <div className="dp-room-body">
                <div className="dp-room-head">
                  <div>
                    <h3>
                      ห้องเรียน {lv.label} ปีที่ {year}
                    </h3>
                    <p>สาขา{data.name}</p>
                  </div>
                  <button className="dp-primary-btn" onClick={() => goCourses(year)}>
                    เข้าห้องเรียน
                  </button>
                </div>

                <div className="dp-room-cols">
                  <div>
                    <h4 className="dp-h4">
                      {hasYearTopics
                        ? `หัวข้อที่ศึกษา ${lv.label} ปีที่ ${year}`
                        : "หัวข้อที่ศึกษาในสาขา (ตัวอย่าง)"}
                    </h4>
                    <ul className="dp-check-list">
                      {yearTopics.map((t) => (
                        <li key={t}>
                          <span className="dp-check">✓</span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="dp-h4">สิ่งที่มีในห้องเรียน</h4>
                    <div className="dp-feature-list">
                      {CLASSROOM_FEATURES.map((f) => (
                        <div className="dp-feature" key={f.title}>
                          <strong>{f.title}</strong>
                          <span>{f.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ===== ทักษะ ===== */}
          <section id="dp-skills" className="dp-section">
            <h2 className="dp-h2">ทักษะที่ได้รับ</h2>
            <div className="dp-chips">
              {data.skills.map((s) => (
                <span className="dp-chip" key={s}>
                  {s}
                </span>
              ))}
            </div>
          </section>

          {/* ===== อาชีพ ===== */}
          <section id="dp-careers" className="dp-section">
            <h2 className="dp-h2">แนวทางประกอบอาชีพและการศึกษาต่อ</h2>
            <div className="dp-career-grid">
              <div className="dp-career-box">
                <h3>อาชีพที่เกี่ยวข้อง</h3>
                <ul>
                  {data.careers.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="dp-career-box">
                <h3>การศึกษาต่อ</h3>
                <p>{level === "ปวส" ? HIGH_FURTHER : data.further}</p>
              </div>
            </div>
          </section>

          {/* ===== ห้องเรียนสาขาอื่น ===== */}
          <section className="dp-section">
            <h2 className="dp-h2">ห้องเรียนสาขาอื่น</h2>
            <div className="dp-other-list">
              {others.map((d) => (
                <button
                  key={d.slug}
                  className="dp-other"
                  style={{ "--oc": d.color }}
                  onClick={() => {
                    const q = d.levels.includes(level) ? `?level=${level}` : "";
                    navigate(`/department/${d.slug}${q}`);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <i className="dp-other-dot"></i>
                  {d.name}
                  <span className="dp-other-level">{d.levels.map((l) => LEVEL_INFO[l].label).join(" / ")}</span>
                </button>
              ))}
            </div>
          </section>

          {/* ===== ติดต่อ ===== */}
          <section className="dp-contact">
            <div className="dp-contact-circle">
              <span>+</span>
            </div>
            <div className="dp-contact-content">
              <span>ติดต่อสอบถาม</span>
              <h2>ต้องการความช่วยเหลือ?</h2>
              <p>หากไม่พบรายวิชาที่ต้องการ หรือพบปัญหาการใช้งาน กรุณาติดต่อห้องวิชาการ</p>
            </div>
          </section>
        </main>

        {/* ================= FOOTER ================= */}
        <footer className="dp-footer">
          <div className="dp-wrap dp-footer-inner">
            <div>
              <p className="dp-footer-name">{COLLEGE}</p>
              <p>ห้องเรียนออนไลน์ สาขา{data.name}</p>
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

  .dp-root, .dp-root * { box-sizing: border-box; }

  .dp-root {
    min-height: 100vh;
    font-family: "Noto Sans Thai", "Sarabun", sans-serif;
    color: #172033;
    background: #ffffff;
    line-height: 1.75;
  }
  .dp-root h1, .dp-root h2, .dp-root h3, .dp-root h4, .dp-root p { margin: 0; }
  .dp-root button { font-family: inherit; cursor: pointer; }

  .dp-wrap {
    width: min(1100px, calc(100% - 40px));
    margin: 0 auto;
  }

  /* ========== HERO ========== */
  .dp-hero {
    background: linear-gradient(135deg, var(--cl) 0%, #ffffff 70%);
    border-bottom: 1px solid #e1e8f0;
    border-top: 5px solid var(--c);
  }
  .dp-hero-inner { padding: 30px 0 44px; }

  .dp-back {
    padding: 6px 14px;
    border: 1px solid #d5e0ec;
    border-radius: 999px;
    background: #fff;
    color: #36516e;
    font-size: 13px;
    font-weight: 600;
  }
  .dp-back:hover { border-color: var(--c); color: var(--c); }

  .dp-hero-badges {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 24px;
  }
  .dp-badge {
    padding: 2px 16px;
    border-radius: 999px;
    background: var(--c);
    color: #fff;
    font-size: 13px;
    font-weight: 800;
  }
  .dp-live {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: #36516e;
    font-size: 13px;
    font-weight: 600;
  }
  .dp-live-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #16a34a;
    box-shadow: 0 0 0 3px rgba(22,163,74,.18);
  }

  .dp-root .dp-title {
    margin-top: 10px;
    color: #173f78;
    font-size: clamp(30px, 5.2vw, 50px);
    font-weight: 800;
    line-height: 1.3;
  }
  .dp-title-en {
    margin-top: 2px;
    color: var(--c);
    font-size: 16px;
    font-weight: 600;
  }
  .dp-tagline {
    max-width: 720px;
    margin-top: 12px;
    color: #49627d;
    font-size: 17px;
  }

  .dp-level-switch {
    display: inline-flex;
    gap: 6px;
    margin-top: 18px;
    padding: 5px;
    border-radius: 14px;
    background: rgba(255,255,255,.8);
    border: 1px solid #d9e3ee;
  }
  .dp-level-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 7px 22px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: #50688a;
    font-size: 15px;
    font-weight: 800;
    line-height: 1.3;
  }
  .dp-level-btn small { font-size: 11px; font-weight: 500; opacity: .85; }
  .dp-level-btn:hover { color: var(--c); }
  .dp-level-btn.is-active { background: var(--c); color: #fff; }

  .dp-hero-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 24px;
  }
  .dp-primary-btn,
  .dp-secondary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 11px 26px;
    border-radius: 12px;
    font-size: 15px;
    font-weight: 700;
    text-decoration: none;
    transition: transform .2s ease, background .2s ease, box-shadow .2s ease;
  }
  .dp-primary-btn {
    border: 1px solid var(--c);
    background: var(--c);
    color: #fff;
  }
  .dp-primary-btn:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(23,63,120,.18);
  }
  .dp-secondary-btn {
    border: 1px solid #c9d7e6;
    background: #fff;
    color: #1e4f91;
  }
  .dp-secondary-btn:hover { transform: translateY(-2px); }

  /* ========== SUBNAV ========== */
  .dp-subnav {
    border-bottom: 1px solid #e5eaf0;
    background: #fff;
  }
  .dp-subnav-inner {
    display: flex;
    gap: 6px;
    padding: 8px 0;
    overflow-x: auto;
    white-space: nowrap;
  }
  .dp-subnav a {
    padding: 6px 14px;
    border-radius: 8px;
    color: #475569;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
  }
  .dp-subnav a:hover { background: var(--cl); color: var(--c); }

  /* ========== SECTIONS ========== */
  .dp-main { padding-bottom: 10px; }

  .dp-section {
    padding: 44px 0;
    border-bottom: 1px solid #edf1f6;
    scroll-margin-top: 20px;
  }
  .dp-root .dp-h2 {
    color: #174581;
    font-size: 26px;
    font-weight: 800;
    line-height: 1.4;
  }
  .dp-sub { margin-top: 2px; color: #60758e; font-size: 15px; }
  .dp-root .dp-h4 {
    margin-bottom: 10px;
    color: #214d86;
    font-size: 16px;
    font-weight: 800;
  }

  /* ========== ABOUT ========== */
  .dp-about-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    gap: 32px;
    margin-top: 18px;
    align-items: start;
  }
  .dp-about-text p {
    max-width: 68ch;
    color: #3d526b;
    font-size: 16px;
  }
  .dp-about-text p + p { margin-top: 12px; }

  .dp-facts {
    padding: 20px 22px;
    border-radius: 14px;
    background: var(--cl);
    border: 1px solid #e1e8f0;
    border-left: 4px solid var(--c);
  }
  .dp-facts h3 { color: #173f78; font-size: 16px; font-weight: 800; }
  .dp-facts dl { margin: 10px 0 0; }
  .dp-facts dl div + div { margin-top: 10px; }
  .dp-facts dt { color: #6b7f96; font-size: 12px; font-weight: 700; }
  .dp-facts dd { margin: 0; color: #28415f; font-size: 14px; font-weight: 600; }

  /* ========== LEARN ========== */
  .dp-learn-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    margin-top: 20px;
  }
  .dp-learn-card {
    padding: 20px 22px;
    border-radius: 14px;
    border: 1px solid #e1e8f0;
    border-top: 3px solid var(--c);
    background: #fff;
  }
  .dp-learn-card h3 { color: #173f78; font-size: 17px; font-weight: 800; }
  .dp-learn-card p { margin-top: 4px; color: #55697f; font-size: 14px; }

  /* ========== CLASSROOM ========== */
  .dp-room {
    margin-top: 20px;
    border-radius: 16px;
    border: 1px solid #d9e3ee;
    background: #fff;
    overflow: hidden;
  }
  .dp-room-tabs {
    display: flex;
    gap: 4px;
    padding: 10px 12px 0;
    background: #eef3f9;
    border-bottom: 1px solid #d9e3ee;
    overflow-x: auto;
  }
  .dp-room-tab {
    padding: 9px 20px;
    border: 1px solid transparent;
    border-bottom: none;
    border-radius: 10px 10px 0 0;
    background: transparent;
    color: #50688a;
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
  }
  .dp-room-tab:hover { color: #174581; }
  .dp-room-tab.is-active {
    margin-bottom: -1px;
    background: #fff;
    border-color: #d9e3ee;
    color: var(--c);
  }

  .dp-room-body { padding: 24px; }
  .dp-room-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px;
    padding-bottom: 18px;
    margin-bottom: 20px;
    border-bottom: 1px solid #edf1f6;
  }
  .dp-room-head h3 { color: #173f78; font-size: 20px; font-weight: 800; }
  .dp-room-head p { color: #60758e; font-size: 14px; }

  .dp-room-cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 28px;
  }

  .dp-check-list { list-style: none; margin: 0; padding: 0; }
  .dp-check-list li {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 5px 0;
    color: #36516e;
    font-size: 14px;
  }
  .dp-check {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    margin-top: 3px;
    flex: 0 0 20px;
    border-radius: 50%;
    background: var(--c);
    color: #fff;
    font-size: 11px;
    font-weight: 800;
  }

  .dp-feature-list { display: grid; gap: 10px; }
  .dp-feature {
    display: flex;
    flex-direction: column;
    padding: 10px 14px;
    border-radius: 10px;
    background: var(--cl);
  }
  .dp-feature strong { color: #173f78; font-size: 14px; font-weight: 800; }
  .dp-feature span { color: #60758e; font-size: 13px; }

  /* ========== SKILLS ========== */
  .dp-chips { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  .dp-chip {
    padding: 6px 16px;
    border-radius: 999px;
    border: 1px solid var(--c);
    background: var(--cl);
    color: #28415f;
    font-size: 14px;
    font-weight: 600;
  }

  /* ========== CAREERS ========== */
  .dp-career-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    margin-top: 20px;
  }
  .dp-career-box {
    padding: 20px 22px;
    border-radius: 14px;
    border: 1px solid #e1e8f0;
    background: #fafcff;
  }
  .dp-career-box h3 { color: #173f78; font-size: 17px; font-weight: 800; }
  .dp-career-box ul { margin: 8px 0 0; padding-left: 20px; color: #3d526b; font-size: 14px; }
  .dp-career-box li { padding: 2px 0; }
  .dp-career-box p { margin-top: 8px; color: #3d526b; font-size: 14px; }

  /* ========== OTHER DEPARTMENTS ========== */
  .dp-other-list { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  .dp-other {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border: 1px solid #d5e0ec;
    border-radius: 10px;
    background: #fff;
    color: #36516e;
    font-size: 13px;
    font-weight: 600;
    transition: border-color .18s ease, background .18s ease;
  }
  .dp-other:hover { border-color: var(--oc); background: #fafcff; }
  .dp-other-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--oc);
  }
  .dp-other-level { color: #8a9bb0; font-size: 12px; }

  /* ========== CONTACT ========== */
  .dp-contact {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18px;
    max-width: 820px;
    margin: 44px auto 48px;
    padding: 23px 28px;
    border-radius: 17px;
    background: linear-gradient(135deg, #eef9ff, #eefbf7);
    border: 1px solid #d8eef0;
  }
  .dp-contact-circle {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 50px;
    height: 50px;
    flex: 0 0 50px;
    border-radius: 50%;
    background: #22a897;
    color: #fff;
    font-size: 26px;
  }
  .dp-contact-content > span { color: #548078; font-size: 12px; }
  .dp-contact h2 { color: #215a55; font-size: 20px; font-weight: 800; }
  .dp-contact p { margin-top: 2px; color: #647d7b; font-size: 13px; }

  /* ========== FOOTER ========== */
  .dp-footer { padding: 25px 0; background: #173f78; color: #c7d8ed; }
  .dp-footer-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    font-size: 13px;
  }
  .dp-footer-name { color: #fff; font-weight: 700; }

  /* ========== RESPONSIVE ========== */
  @media (max-width: 850px) {
    .dp-about-grid { grid-template-columns: 1fr; gap: 22px; }
    .dp-room-cols { grid-template-columns: 1fr; gap: 22px; }
  }

  @media (max-width: 600px) {
    .dp-wrap { width: calc(100% - 28px); }
    .dp-hero-inner { padding: 22px 0 34px; }
    .dp-tagline { font-size: 15px; }
    .dp-hero-buttons { display: grid; grid-template-columns: 1fr; }
    .dp-level-btn { padding: 7px 14px; }
    .dp-level-btn small { display: none; }
    .dp-section { padding: 34px 0; }
    .dp-root .dp-h2 { font-size: 22px; }
    .dp-learn-grid, .dp-career-grid { grid-template-columns: 1fr; }
    .dp-room-body { padding: 18px 16px; }
    .dp-room-head .dp-primary-btn { width: 100%; }
    .dp-contact { flex-direction: column; padding: 25px 18px; text-align: center; }
    .dp-footer-inner { flex-direction: column; text-align: center; }
  }

  @media (prefers-reduced-motion: reduce) {
    .dp-primary-btn, .dp-secondary-btn, .dp-other { transition: none; }
    .dp-primary-btn:hover, .dp-secondary-btn:hover { transform: none; }
  }
`;