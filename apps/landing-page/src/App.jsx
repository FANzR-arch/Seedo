/*
[INPUT]  ：React, Lucide-SVG Icons, local assets/media
[OUTPUT] ：Seedo Official Landing Page (Responsive Web UI)
[POS]    ：apps/landing-page/src/App.jsx (Main Application Component)
[DECISION]：Integrate Neubrutalism style with inline SVG icons for robustness in monorepo; used React.useMemo for global CSS injection to enable high-performance micro-animations without external dependencies.
*/
import React from "react";

// Inline SVG Icons for 100% stability in Monorepo
const Icons = {
  Download: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  ),
  Sparkles: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="32"
      height="32"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
      <path d="M5 3v4" />
      <path d="M19 17v4" />
      <path d="M3 5h4" />
      <path d="M17 19h4" />
    </svg>
  ),
  ShieldCheck: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="32"
      height="32"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
  Layout: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="32"
      height="32"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <line x1="3" x2="21" y1="9" y2="9" />
      <line x1="9" x2="9" y1="21" y2="9" />
    </svg>
  ),
  Zap: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  ),
  CheckCircle: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  ExternalLink: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" x2="21" y1="14" y2="3" />
    </svg>
  ),
  Github: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  ),
  Monitor: () => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="14" x="2" y="3" rx="2" />
      <line x1="8" x2="16" y1="21" y2="21" />
      <line x1="12" x2="12" y1="17" y2="21" />
    </svg>
  ),
};

// 轮播图片数组 - 对应 public/gallery/ 文件夹下的新图
const slides = [
  "gallery/01.jpg",
  "gallery/02.jpg",
  "gallery/03.jpg",
  "gallery/04.jpg",
  "gallery/05.jpg",
  "gallery/06.jpg",
];

const App = () => {
  // 轮播状态
  const [currentSlide, setCurrentSlide] = React.useState(0);
  // 视图模式：'gallery' (图片轮播) 或 'video' (演示视频)
  const [viewMode, setViewMode] = React.useState("gallery");

  // 注入全局动效 CSS
  const styleSheet = React.useMemo(
    () => (
      <style>{`
            @keyframes seedo-float {
                0% { transform: rotate(-1.5deg) translateY(0px); }
                50% { transform: rotate(-0.5deg) translateY(-10px); }
                100% { transform: rotate(-1.5deg) translateY(0px); }
            }
            @keyframes seedo-reveal {
                from { opacity: 0; transform: translateY(20px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .neubrut-btn { transition: all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important; }
            .neubrut-btn:hover {
                transform: translate(-3px, -3px) !important;
                box-shadow: 8px 8px 0 0 #111 !important;
            }
            .neubrut-btn:active {
                transform: translate(1px, 1px) !important;
                box-shadow: 2px 2px 0 0 #111 !important;
            }
            .neubrut-card { transition: all 0.3s ease !important; }
            .neubrut-card:hover {
                transform: translate(-2px, -2px) !important;
                box-shadow: 12px 12px 0 0 #111 !important;
            }
            .float-qr {
                animation: seedo-float 4s ease-in-out infinite;
                transition: transform 0.3s ease;
            }
            .float-qr:hover {
                animation-play-state: paused;
                transform: scale(1.02) rotate(0deg) !important;
            }
        `}</style>
    ),
    [],
  );

  // 自动轮播逻辑 (仅在 gallery 模式下运行)
  React.useEffect(() => {
    if (slides.length <= 1 || viewMode !== "gallery") return;

    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 6000);

    return () => clearInterval(interval);
  }, [viewMode]);

  return (
    <div
      className="landing-page"
      style={{
        backgroundColor: "#f3f0ec",
        backgroundImage:
          "linear-gradient(rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.05) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
        minHeight: "100vh",
        color: "#111",
      }}
    >
      {styleSheet}
      {/* Navigation */}
      <nav
        style={{
          padding: "24px 0",
          borderBottom: "2px solid #111",
          background: "white",
          position: "sticky",
          top: 0,
          zIndex: 100,
        }}
      >
        <div
          className="container"
          style={{
            maxWidth: "1100px",
            margin: "0 auto",
            padding: "0 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                border: "2px solid #111",
                background: "#1ba776ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "3px 3px 0 0 #111",
                overflow: "hidden",
              }}
            >
              <img
                src="logo.svg"
                alt="Seedo Logo"
                style={{ width: "80%", height: "80%", objectFit: "contain" }}
              />
            </div>
            <span
              style={{
                fontWeight: 900,
                fontSize: "1.5rem",
                letterSpacing: "-0.02em",
              }}
            >
              SEEDO
            </span>
          </div>
          <div style={{ display: "flex", gap: "32px", fontWeight: 700 }}>
            <a
              href="#features"
              style={{ textDecoration: "none", color: "#111" }}
            >
              功能
            </a>
            <a href="#guide" style={{ textDecoration: "none", color: "#111" }}>
              指南
            </a>
            <a
              href="#download"
              style={{ textDecoration: "none", color: "#111" }}
            >
              下载
            </a>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section style={{ padding: "80px 0", textAlign: "center" }}>
        <div
          className="container"
          style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 24px" }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                padding: "4px 12px",
                border: "1px solid #111",
                fontWeight: 800,
                fontSize: "0.8rem",
                background: "#D9C688",
                boxShadow: "2px 2px 0 0 #111",
                textTransform: "uppercase",
                marginBottom: "24px",
              }}
            >
              Seedo v4.3.4
            </div>
            <h1
              style={{
                fontSize: "clamp(2.5rem, 8vw, 5rem)",
                fontWeight: 900,
                lineHeight: 1.1,
                marginBottom: "24px",
                letterSpacing: "-0.04em",
              }}
            >
              种下时间，用意图养护
              <br />
              <span style={{ color: "#1ba776ff" }}>收获成长</span>
            </h1>
            <p
              style={{
                fontSize: "1.1rem",
                maxWidth: "800px",
                margin: "0 auto 40px",
                color: "#4B4B4B",
                fontWeight: 600,
                lineHeight: 1.6,
              }}
            >
              一款面向个人成长的工具：以时间为复利，把成长当作项目。
              <br />
              每天播种一小步，持续记录与复盘，让成长可视化。
              <br />
              真正改变你的，从来不是某一天的冲刺，而是日复一日的坚持。
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "20px",
                flexWrap: "wrap",
                marginBottom: "60px",
              }}
            >
              <a
                href="#download"
                className="neubrut-btn"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "12px",
                  background: "#1ba776ff",
                  color: "#111",
                  border: "2px solid #111",
                  padding: "16px 32px",
                  fontWeight: 800,
                  fontSize: "1.1rem",
                  textDecoration: "none",
                  boxShadow: "4px 4px 0 0 #111",
                  cursor: "pointer",
                  transition:
                    "all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
                }}
              >
                <Icons.Download />
                获取 Seedo
              </a>
              <button
                onClick={() =>
                  setViewMode(viewMode === "gallery" ? "video" : "gallery")
                }
                className="neubrut-btn"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "12px",
                  background: "white",
                  color: "#111",
                  border: "2px solid #111",
                  padding: "16px 32px",
                  fontWeight: 800,
                  fontSize: "1.1rem",
                  boxShadow: "4px 4px 0 0 #111",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  transition:
                    "all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
                }}
              >
                <Icons.Monitor />
                {viewMode === "gallery" ? "展示视频" : "返回相册"}
              </button>
            </div>

            {/* Media Container: Toggle between Video and Gallery */}
            <div
              className="neubrut-card"
              style={{
                position: "relative",
                maxWidth: "1200px",
                margin: "0 auto 80px",
                border: "3px solid #111",
                borderRadius: "16px",
                boxShadow: "12px 12px 0 0 #111",
                overflow: "hidden",
                background: "#fff",
                aspectRatio: "16/10",
                transition: "all 0.5s cubic-bezier(0.25, 1, 0.5, 1)",
              }}
            >
              {viewMode === "video" ? (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "#000",
                    borderRadius: "4px",
                    overflow: "hidden",
                  }}
                >
                  <iframe
                    src="//player.bilibili.com/player.html?bvid=BV16RcYzmEQf&page=1&high_quality=1&danmaku=0"
                    scrolling="no"
                    border="0"
                    frameBorder="no"
                    framespacing="0"
                    allowFullScreen={true}
                    style={{ width: "100%", height: "100%" }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "#fff", // 背景改为纯白，与图片更融合
                    borderRadius: "4px",
                    overflow: "hidden",
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      width: "100%",
                      height: "100%",
                      transition:
                        "transform 0.6s cubic-bezier(0.25, 1, 0.5, 1)",
                      transform: `translateX(-${currentSlide * 100}%)`,
                    }}
                  >
                    {slides.map((src, index) => (
                      <div
                        key={index}
                        style={{
                          minWidth: "100%",
                          height: "100%",
                          position: "relative",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "0 40px", // 添加左右留白边框
                        }}
                      >
                        <img
                          src={src}
                          alt={`Seedo App Interface ${index + 1}`}
                          style={{
                            width: "100%", // 强制宽度占满
                            height: "100%", // 强制高度占满
                            objectFit: "contain", // 仍然保持比例，不拉伸，不裁剪
                            display: "block",
                          }}
                        />
                      </div>
                    ))}
                  </div>

                  {/* 指示器圆点 */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: "16px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      display: "flex",
                      gap: "10px",
                      zIndex: 10,
                    }}
                  >
                    {slides.map((_, index) => (
                      <div
                        key={index}
                        onClick={() => setCurrentSlide(index)}
                        style={{
                          width: "8px",
                          height: "8px",
                          borderRadius: "50%",
                          background:
                            index === currentSlide ? "#1ba776ff" : "#ced4da",
                          cursor: "pointer",
                          transition: "all 0.3s",
                          transform:
                            index === currentSlide ? "scale(1.2)" : "scale(1)",
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How It Works (Usage Guide) Section */}
      <section
        id="guide"
        style={{
          padding: "80px 0",
          background: "#D9C68820",
          borderTop: "2px solid #111",
        }}
      >
        <div
          className="container"
          style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 24px" }}
        >
          <div style={{ textAlign: "center", marginBottom: "60px" }}>
            <h2
              style={{
                fontSize: "3rem",
                fontWeight: 900,
                marginBottom: "16px",
              }}
            >
              极其简单的三步
            </h2>
            <div
              style={{
                width: "80px",
                height: "8px",
                background: "#1ba776ff",
                margin: "0 auto",
                border: "2px solid black",
              }}
            />
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "32px",
              marginBottom: "80px",
            }}
          >
            {/* Step 1 */}
            <div style={{ textAlign: "center" }}>
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  background: "#fff",
                  border: "1px solid #111",
                  borderRadius: "50%",
                  margin: "0 auto 24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "24px",
                  fontWeight: 900,
                  boxShadow: "4px 4px 0 0 #1ba776ff",
                }}
              >
                1
              </div>
              <h3
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "12px",
                }}
              >
                随时记录
              </h3>
              <p style={{ color: "#4B4B4B" }}>
                无需关注格式，像聊天一样自然。捕捉灵感，记录任务，此时此刻，想记就记。
              </p>
            </div>
            {/* Step 2 */}
            <div style={{ textAlign: "center" }}>
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  background: "#fff",
                  border: "1px solid #111",
                  borderRadius: "50%",
                  margin: "0 auto 24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "24px",
                  fontWeight: 900,
                  boxShadow: "4px 4px 0 0 #1ba776ff",
                }}
              >
                2
              </div>
              <h3
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "12px",
                }}
              >
                AI 自动整理
              </h3>
              <p style={{ color: "#4B4B4B" }}>
                智能识别你的意图，自动将碎片化记录转化为结构化的每日日报，让复盘毫不费力。
              </p>
            </div>
            {/* Step 3 */}
            <div style={{ textAlign: "center" }}>
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  background: "#fff",
                  border: "1px solid #111",
                  borderRadius: "50%",
                  margin: "0 auto 24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "24px",
                  fontWeight: 900,
                  boxShadow: "4px 4px 0 0 #1ba776ff",
                }}
              >
                3
              </div>
              <h3
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "12px",
                }}
              >
                成长可视化
              </h3>
              <p style={{ color: "#4B4B4B" }}>
                看着热力图一天天被点亮，用直观的数据量化你的努力，感受时间带来的复利。
              </p>
            </div>
          </div>

          {/* Quick Start Guide Section - Vertical "Checklist" Edition */}
          <div
            style={{
              background: "white",
              border: "3px solid #111",
              boxShadow: "12px 12px 0 0 #111",
              padding: "48px 40px",
              textAlign: "left",
              position: "relative",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                marginBottom: "40px",
              }}
            >
              <div
                style={{
                  padding: "8px 16px",
                  background: "#111",
                  color: "#1ba776ff",
                  fontWeight: 900,
                  fontSize: "1.2rem",
                  transform: "rotate(-2deg)",
                }}
              >
                使用指南
              </div>
              <h2
                style={{
                  fontSize: "2.2rem",
                  fontWeight: 900,
                  margin: 0,
                  letterSpacing: "-0.02em",
                }}
              >
                保姆级上手教程
              </h2>
            </div>

            <p
              style={{
                fontSize: "1.1rem",
                color: "#111",
                fontWeight: 400,
                marginBottom: "40px",
                lineHeight: 1.7,
                paddingBottom: "24px",
                borderBottom: "2px dashed #ddd",
              }}
            >
              Seedo 的记录功能
              <span
                style={{
                  background: "#1ba77625",
                  padding: "2px 4px",
                  fontWeight: 700,
                  borderRadius: "2px",
                }}
              >
                不需要任何设置
              </span>
              ，
              <span
                style={{
                  background: "#1ba77625",
                  padding: "2px 4px",
                  fontWeight: 700,
                  borderRadius: "2px",
                }}
              >
                安装即可直接使用
              </span>
              。它会在后台静默运行，占用很少的内存。您可以随时打开查看每日的使用记录。如果您想获取更加丰富的体验，请查看下面的详细信息：
            </p>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "16px" }}
            >
              {/* Step 1: Download & Install */}
              <div
                style={{
                  padding: "24px",
                  border: "2px solid #111",
                  background: "#f8f9fa",
                  display: "flex",
                  gap: "20px",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 900,
                    color: "#1ba776ff",
                    minWidth: "40px",
                  }}
                >
                  01
                </div>
                <div>
                  <h4
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 900,
                      marginBottom: "8px",
                    }}
                  >
                    下载与安装
                  </h4>
                  <p
                    style={{
                      fontSize: "0.95rem",
                      color: "#4B4B4B",
                      lineHeight: 1.6,
                    }}
                  >
                    下载后解压压缩包。双击
                    <strong>“Seedo_4.3.4_x64-setup”</strong>即可按步骤安装。
                  </p>
                </div>
              </div>

              {/* Step 2: Plugin */}
              <div
                style={{
                  padding: "24px",
                  border: "2px solid #111",
                  background: "#fff",
                  display: "flex",
                  gap: "20px",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 900,
                    color: "#CC7A73",
                    minWidth: "40px",
                  }}
                >
                  02
                </div>
                <div>
                  <h4
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 900,
                      marginBottom: "8px",
                    }}
                  >
                    安装浏览器插件
                  </h4>
                  <p
                    style={{
                      fontSize: "0.95rem",
                      color: "#4B4B4B",
                      lineHeight: 1.6,
                    }}
                  >
                    安装后，右键桌面 Seedo 图标，打开文件所在位置，打开{" "}
                    <strong>resources</strong> 文件夹，其中为浏览器插件。打开
                    Chrome 或 Edge 浏览器，在地址栏输入{" "}
                    <code style={{ background: "#eee", padding: "0 4px" }}>
                      chrome://extensions
                    </code>{" "}
                    并回车。先在右上角找到<strong>【开发者模式】</strong>
                    并点击开启，然后点击出现的
                    <strong>【加载已解压的扩展程序】</strong>
                    按钮，选中刚才解压出来的 <strong>extension</strong>{" "}
                    文件夹。看到 Seedo 图标出现即代表成功。{"\n"}
                    <span
                      style={{
                        display: "block",
                        marginTop: "8px",
                        color: "#CC7A73",
                        fontWeight: 700,
                      }}
                    >
                      （不安装浏览器插件会导致无法统计到具体的网页信息，仅能统计到浏览器的使用时间。）
                    </span>
                  </p>
                </div>
              </div>

              {/* Step 3: API */}
              <div
                style={{
                  padding: "24px",
                  border: "2px solid #111",
                  background: "#f8f9fa",
                  display: "flex",
                  gap: "20px",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 900,
                    color: "#8E9CB0",
                    minWidth: "40px",
                  }}
                >
                  03
                </div>
                <div>
                  <h4
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 900,
                      marginBottom: "8px",
                    }}
                  >
                    配置 AI API
                  </h4>
                  <p
                    style={{
                      fontSize: "0.95rem",
                      color: "#4B4B4B",
                      lineHeight: 1.6,
                    }}
                  >
                    本工具免费使用，暂时不自带 AI API，因此您需要自行获取您的
                    API 填入即可使用 AI 功能。
                  </p>
                </div>
              </div>

              {/* Step 4: Run & Input */}
              <div
                style={{
                  padding: "24px",
                  border: "2px solid #111",
                  background: "#fff",
                  display: "flex",
                  gap: "20px",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 900,
                    color: "#1ba776ff",
                    minWidth: "40px",
                  }}
                >
                  04
                </div>
                <div>
                  <h4
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 900,
                      marginBottom: "8px",
                    }}
                  >
                    启动与记录
                  </h4>
                  <p
                    style={{
                      fontSize: "0.95rem",
                      color: "#4B4B4B",
                      lineHeight: 1.6,
                    }}
                  >
                    软件启动后会常驻在后台。在任何时候，可以双击任务栏图标唤起界面，在概览界面输入您的今日计划，或者您的今日总结。
                  </p>
                </div>
              </div>

              {/* Step 5: Visualization */}
              <div
                style={{
                  padding: "24px",
                  border: "2px solid #111",
                  background: "#f8f9fa",
                  display: "flex",
                  gap: "20px",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 900,
                    color: "#D9C688",
                    minWidth: "40px",
                  }}
                >
                  05
                </div>
                <div>
                  <h4
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 900,
                      marginBottom: "8px",
                    }}
                  >
                    可视化看板
                  </h4>
                  <p
                    style={{
                      fontSize: "0.95rem",
                      color: "#4B4B4B",
                      lineHeight: 1.6,
                    }}
                  >
                    点击界面左侧边栏图标，即可切换可视化看板。在这里你可以看到每天的工作时长、时间分配饼图以及坚持记录的热力图。AI
                    还会根据记录为你生成简明扼要的复盘分析，帮你不断优化每一天。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section
        id="features"
        style={{
          padding: "100px 0",
          background: "white",
          borderTop: "2px solid #111",
        }}
      >
        <div
          className="container"
          style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 24px" }}
        >
          <div style={{ textAlign: "center", marginBottom: "60px" }}>
            <h2
              style={{
                fontSize: "3rem",
                fontWeight: 900,
                marginBottom: "16px",
              }}
            >
              为什么选择 Seedo?
            </h2>
            <div
              style={{
                width: "80px",
                height: "8px",
                background: "#1ba776ff",
                margin: "0 auto",
                border: "2px solid black",
              }}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: "32px",
            }}
          >
            {/* AI Card */}
            <div
              className="neubrut-card"
              style={{
                background: "#D9C68815",
                padding: "40px",
                border: "2px solid #111",
                boxShadow: "6px 6px 0 0 #111",
              }}
            >
              <div
                style={{
                  width: "60px",
                  height: "60px",
                  background: "#D9C688",
                  border: "2px solid black",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "24px",
                  boxShadow: "4px 4px 0 0 black",
                }}
              >
                <Icons.Sparkles />
              </div>
              <h3
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "16px",
                }}
              >
                AI 驱动成长
              </h3>
              <p style={{ color: "#4B4B4B", fontWeight: 500, lineHeight: 1.6 }}>
                结合大模型。不止是总结，更能深度分析你的时间投入与情绪起伏，做你的私人成长教练。
              </p>
            </div>

            {/* Performance Card - Replaced Design Card */}
            <div
              className="neubrut-card"
              style={{
                background: "#1ba776ff15",
                padding: "40px",
                border: "2px solid #111",
                boxShadow: "6px 6px 0 0 #111",
              }}
            >
              <div
                style={{
                  width: "60px",
                  height: "60px",
                  background: "#1ba776ff",
                  border: "2px solid black",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "24px",
                  boxShadow: "4px 4px 0 0 black",
                }}
              >
                <Icons.Zap />
              </div>
              <h3
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "16px",
                }}
              >
                轻量极速体验
              </h3>
              <p style={{ color: "#4B4B4B", fontWeight: 500, lineHeight: 1.6 }}>
                秒级启动，快捷键一键唤起。0 广告，0 推送，0
                冗余后台。专注于记录本身，不打扰是我的温柔。
              </p>
            </div>

            {/* Privacy Card */}
            <div
              className="neubrut-card"
              style={{
                background: "#CC7A7315",
                padding: "40px",
                border: "2px solid #111",
                boxShadow: "6px 6px 0 0 #111",
              }}
            >
              <div
                style={{
                  width: "60px",
                  height: "60px",
                  background: "#CC7A73",
                  border: "2px solid black",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "24px",
                  boxShadow: "4px 4px 0 0 black",
                }}
              >
                <Icons.ShieldCheck />
              </div>
              <h3
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "16px",
                }}
              >
                本地隐私堡垒
              </h3>
              <p style={{ color: "#4B4B4B", fontWeight: 500, lineHeight: 1.6 }}>
                数据基于本地 SQLite
                存储，不主动联网上传，支持全量导出。即使断网也能完整使用，安全感拉满。
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Community Access Section */}
      <section
        id="download"
        style={{ padding: "100px 0", textAlign: "center" }}
      >
        <div
          className="container"
          style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 24px" }}
        >
          <div
            style={{
              padding: "80px 40px",
              background: "#1ba776ff",
              border: "2px solid #111",
              boxShadow: "10px 10px 0 0 #111",
              borderRadius: "24px",
            }}
          >
            <h2
              style={{
                fontSize: "clamp(2.5rem, 6vw, 4rem)",
                fontWeight: 900,
                marginBottom: "32px",
                color: "#111",
                letterSpacing: "-0.02em",
              }}
            >
              “交个朋友”
            </h2>
            <div
              style={{
                fontSize: "1.1rem",
                color: "#111",
                maxWidth: "800px",
                margin: "0 auto 64px",
                fontWeight: 500,
                lineHeight: 1.8,
                textAlign: "center", // 改为居中对齐，视觉更平稳
                letterSpacing: "0.01em",
                whiteSpace: "pre-wrap",
              }}
            >
              Seedo 是我在转型 AI 方向过程中的一个阶段性实践。它是一款纯粹的
              vibe coding 作品————以真实需求为锚点，由我与 AI
              深度协作而成，其中沉淀了我对产品+系统性思维的思考。{"\n\n"}
              感谢您看到这里，我希望能借此契机，认识更多对 AI
              领域充满热忱的朋友。欢迎随时找我唠嗑、交流，让我们一起分享，一起探索，一起见证
              AI 带来的改变。
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "60px",
                flexWrap: "wrap",
                alignItems: "flex-start", // 对齐到顶部
                textAlign: "left",
              }}
            >
              {/* QR Code Container */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "20px",
                }}
              >
                <div
                  className="float-qr"
                  style={{
                    background: "white",
                    border: "3px solid #111",
                    padding: "24px",
                    boxShadow: "8px 8px 0 0 #111",
                    transform: "rotate(-1.5deg)",
                    transition: "transform 0.3s ease",
                  }}
                >
                  <div
                    style={{
                      width: "200px",
                      height: "200px",
                      background: "#fff",
                      border: "1px solid #eee",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                    }}
                  >
                    <img
                      src="gzh.jpg"
                      alt="公众号二维码"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                    />
                  </div>
                  <p
                    style={{
                      marginTop: "16px",
                      fontSize: "1rem",
                      fontWeight: 900,
                      letterSpacing: "0.05em",
                    }}
                  >
                    回复关键词：Seedo
                  </p>
                </div>
              </div>

              {/* CTA List & Buttons */}
              <div style={{ maxWidth: "420px", paddingTop: "10px" }}>
                <div style={{ marginBottom: "32px" }}>
                  <h4
                    style={{
                      fontWeight: 900,
                      fontSize: "1.35rem",
                      marginBottom: "20px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span style={{ color: "#111" }}>扫码关注公众号获取：</span>
                  </h4>
                  <ul
                    style={{
                      paddingLeft: "0",
                      listStyle: "none",
                      fontWeight: 600,
                      lineHeight: 2.2,
                      fontSize: "1.1rem",
                    }}
                  >
                    <li
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          width: "6px",
                          height: "6px",
                          background: "#111",
                          borderRadius: "50%",
                        }}
                      />
                      获取 Seedo v4.3.4 最新下载链接
                    </li>
                    <li
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          width: "6px",
                          height: "6px",
                          background: "#111",
                          borderRadius: "50%",
                        }}
                      />
                      留言反馈您的宝贵建议或吐槽
                    </li>
                    <li
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          width: "6px",
                          height: "6px",
                          background: "#111",
                          borderRadius: "50%",
                        }}
                      />
                      分享您的使用经验与成长故事
                    </li>
                    <li
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          width: "6px",
                          height: "6px",
                          background: "#111",
                          borderRadius: "50%",
                        }}
                      />
                      与我直接交流、唠嗑、开启 AI 之旅
                    </li>
                  </ul>
                </div>
                <div style={{ display: "flex", gap: "20px" }}>
                  <a
                    href="https://xhslink.com/m/9prwPCA7jsG"
                    target="_blank"
                    className="neubrut-btn"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "10px",
                      background: "#111",
                      color: "white",
                      border: "3px solid #111",
                      padding: "14px 28px",
                      fontWeight: 800,
                      fontSize: "1rem",
                      textDecoration: "none",
                      boxShadow: "6px 6px 0 0 rgba(0,0,0,0.2)",
                      cursor: "pointer",
                      borderRadius: "4px",
                      transition:
                        "all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
                    }}
                  >
                    <Icons.ExternalLink />
                    小红书
                  </a>
                  <a
                    href="https://x.com/Formulasearch"
                    target="_blank"
                    className="neubrut-btn"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "10px",
                      background: "white",
                      color: "#111",
                      border: "3px solid #111",
                      padding: "14px 28px",
                      fontWeight: 800,
                      fontSize: "1rem",
                      textDecoration: "none",
                      boxShadow: "6px 6px 0 0 #111",
                      cursor: "pointer",
                      borderRadius: "4px",
                      transition:
                        "all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
                    }}
                  >
                    <Icons.Monitor />X (Twitter)
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        style={{
          padding: "60px 0",
          borderTop: "2px solid #111",
          background: "white",
          textAlign: "center",
        }}
      >
        <div
          className="container"
          style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 24px" }}
        >
          <div
            style={{
              fontWeight: 900,
              fontSize: "1.5rem",
              marginBottom: "12px",
            }}
          >
            SEEDO
          </div>
          <p style={{ color: "#4B4B4B", fontSize: "0.9rem", fontWeight: 500 }}>
            Designed by Philip Van.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
