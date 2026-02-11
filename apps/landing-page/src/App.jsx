import React from 'react';

// Inline SVG Icons for 100% stability in Monorepo
const Icons = {
    Download: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></svg>
    ),
    Sparkles: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" /><path d="M5 3v4" /><path d="M19 17v4" /><path d="M3 5h4" /><path d="M17 19h4" /></svg>
    ),
    ShieldCheck: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>
    ),
    Layout: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><line x1="3" x2="21" y1="9" y2="9" /><line x1="9" x2="9" y1="21" y2="9" /></svg>
    ),
    Zap: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
    ),
    CheckCircle: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
    ),
    ExternalLink: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" x2="21" y1="14" y2="3" /></svg>
    ),
    Github: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" /><path d="M9 18c-4.51 2-5-2-7-2" /></svg>
    ),
    Monitor: () => (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="3" rx="2" /><line x1="8" x2="16" y1="21" y2="21" /><line x1="12" x2="12" y1="17" y2="21" /></svg>
    )
};

// 动态导入 assets/slides 文件夹下的所有图片
// 添加新图片只需放入 src/assets/slides/ 文件夹即可自动加载
const slideImages = import.meta.glob('./assets/slides/*.{png,jpg,jpeg,svg}', { eager: true });
const slides = Object.values(slideImages).map(mod => mod.default);

const App = () => {
    // 轮播状态
    const [currentSlide, setCurrentSlide] = React.useState(0);

    // 自动轮播逻辑
    React.useEffect(() => {
        if (slides.length <= 1) return; // 如果只有一张或没有图片，不轮播

        const interval = setInterval(() => {
            setCurrentSlide((prev) => (prev + 1) % slides.length);
        }, 6000); // 6秒切换一次

        return () => clearInterval(interval);
    }, []);

    return (
        <div className="landing-page" style={{
            backgroundColor: '#f3f0ec',
            backgroundImage: 'linear-gradient(rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.05) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            minHeight: '100vh',
            color: '#111'
        }}>
            {/* Navigation */}
            <nav style={{ padding: '24px 0', borderBottom: '2px solid #111', background: 'white', position: 'sticky', top: 0, zIndex: 100 }}>
                <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                            width: '40px',
                            height: '40px',
                            border: '2px solid #111',
                            background: '#1ba776ff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '3px 3px 0 0 #111',
                            overflow: 'hidden'
                        }}>
                            <img src="/logo.svg" alt="Seedo Logo" style={{ width: '80%', height: '80%', objectFit: 'contain' }} />
                        </div>
                        <span style={{ fontWeight: 900, fontSize: '1.5rem', letterSpacing: '-0.02em' }}>SEEDO</span>
                    </div>
                    <div style={{ display: 'flex', gap: '32px', fontWeight: 700 }}>
                        <a href="#features" style={{ textDecoration: 'none', color: '#111' }}>功能</a>
                        <a href="#guide" style={{ textDecoration: 'none', color: '#111' }}>指南</a>
                        <a href="#download" style={{ textDecoration: 'none', color: '#111' }}>下载</a>
                    </div>
                </div>
            </nav>

            {/* Hero Section */}
            <section style={{ padding: '80px 0', textAlign: 'center' }}>
                <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>
                    <div>
                        <div style={{
                            display: 'inline-block',
                            padding: '4px 12px',
                            border: '1px solid #111',
                            fontWeight: 800,
                            fontSize: '0.8rem',
                            background: '#D9C688',
                            boxShadow: '2px 2px 0 0 #111',
                            textTransform: 'uppercase',
                            marginBottom: '24px'
                        }}>
                            v4.3.2 现在可用
                        </div>
                        <h1 style={{
                            fontSize: 'clamp(2.5rem, 8vw, 5rem)',
                            fontWeight: 900,
                            lineHeight: 1.1,
                            marginBottom: '24px',
                            letterSpacing: '-0.04em'
                        }}>
                            种下时间，用意图养护<br />
                            <span style={{ color: '#1ba776ff' }}>收获更好的自己</span>
                        </h1>
                        <p style={{
                            fontSize: '1.25rem',
                            maxWidth: '800px',
                            margin: '0 auto 40px',
                            color: '#4B4B4B',
                            fontWeight: 500,
                            lineHeight: 1.6
                        }}>
                            一款面向个人成长的工具：用时间做复利，把成长当作项目。<br />
                            每天播种一小步，持续记录与复盘，让成长可视化. 真正改变你的，从来不是某一天的冲刺，而是日复一日的坚持与生长。
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', flexWrap: 'wrap', marginBottom: '80px' }}>
                            <a href="#download" style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '12px',
                                background: '#1ba776ff',
                                color: '#111',
                                border: '2px solid #111',
                                padding: '16px 32px',
                                fontWeight: 800,
                                fontSize: '1.1rem',
                                textDecoration: 'none',
                                boxShadow: '4px 4px 0 0 #111',
                                cursor: 'pointer'
                            }}>
                                <Icons.Download />
                                免费下载 Seedo
                            </a>
                            <a href="https://xhslink.com/m/9prwPCA7jsG" target="_blank" style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '12px',
                                background: 'white',
                                color: '#111',
                                border: '2px solid #111',
                                padding: '16px 32px',
                                fontWeight: 800,
                                fontSize: '1.1rem',
                                textDecoration: 'none',
                                boxShadow: '4px 4px 0 0 #111',
                                cursor: 'pointer'
                            }}>
                                <Icons.ExternalLink />
                                查看演示视频
                            </a>
                        </div>

                        {/* 自动轮播画廊 - 横向滑动 */}
                        <div style={{
                            position: 'relative',
                            maxWidth: '1200px', // 更宽以展示更多细节
                            margin: '0 auto',
                            border: '3px solid #111', // 外层黑框
                            borderRadius: '16px', // 加大圆角
                            boxShadow: '10px 10px 0 0 #111', // 稍微柔和一点的阴影
                            overflow: 'hidden',
                            background: '#fff', // 背景改为纯白，作为内框颜色
                            padding: '16px', // 这里的 Padding 就是那个“白色的边框”
                            aspectRatio: '16/10' // 调整比例
                        }}>
                            {/* 屏幕区域 - 与白色边框形成对比 */}
                            <div style={{
                                width: '100%',
                                height: '100%',
                                background: '#f1f3f5', // 屏幕背景色（淡灰）
                                borderRadius: '4px', // 屏幕微圆角
                                border: '1px solid #e9ecef',
                                overflow: 'hidden',
                                position: 'relative'
                            }}>
                                <div style={{
                                    display: 'flex',
                                    width: '100%',
                                    height: '100%',
                                    transition: 'transform 0.6s cubic-bezier(0.25, 1, 0.5, 1)',
                                    transform: `translateX(-${currentSlide * 100}%)`
                                }}>
                                    {slides.map((src, index) => (
                                        <div key={src} style={{
                                            minWidth: '100%',
                                            height: '100%',
                                            position: 'relative',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            padding: '20px'
                                        }}>
                                            <img
                                                src={src}
                                                alt={`Seedo App Interface ${index + 1}`}
                                                style={{
                                                    maxWidth: '100%',
                                                    maxHeight: '100%',
                                                    width: 'auto',
                                                    height: 'auto',
                                                    objectFit: 'contain',
                                                    display: 'block',
                                                    filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.08))'
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>

                                {/* 指示器圆点 - 位于屏幕内 */}
                                <div style={{
                                    position: 'absolute',
                                    bottom: '16px',
                                    left: '50%',
                                    transform: 'translateX(-50%)',
                                    display: 'flex',
                                    gap: '10px',
                                    zIndex: 10
                                }}>
                                    {slides.map((_, index) => (
                                        <div
                                            key={index}
                                            onClick={() => setCurrentSlide(index)}
                                            style={{
                                                width: '8px',
                                                height: '8px',
                                                borderRadius: '50%',
                                                background: index === currentSlide ? '#1ba776ff' : '#ced4da',
                                                cursor: 'pointer',
                                                transition: 'all 0.3s',
                                                transform: index === currentSlide ? 'scale(1.2)' : 'scale(1)'
                                            }}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            </section>

            {/* How It Works (Usage Guide) Section */}
            <section id="guide" style={{ padding: '80px 0', background: '#D9C68820', borderTop: '2px solid #111' }}>
                <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>
                    <div style={{ textAlign: 'center', marginBottom: '60px' }}>
                        <h2 style={{ fontSize: '3rem', fontWeight: 900, marginBottom: '16px' }}>极其简单的三步</h2>
                        <div style={{ width: '80px', height: '8px', background: '#1ba776ff', margin: '0 auto', border: '2px solid black' }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '32px' }}>
                        {/* Step 1 */}
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '64px', height: '64px', background: '#fff', border: '1px solid #111', borderRadius: '50%', margin: '0 auto 24px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', fontWeight: 900, boxShadow: '4px 4px 0 0 #1ba776ff'
                            }}>1</div>
                            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '12px' }}>随时记录</h3>
                            <p style={{ color: '#4B4B4B' }}>无需关注格式，像聊天一样自然。捕捉灵感，记录任务，此时此刻，想记就记。</p>
                        </div>
                        {/* Step 2 */}
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '64px', height: '64px', background: '#fff', border: '1px solid #111', borderRadius: '50%', margin: '0 auto 24px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', fontWeight: 900, boxShadow: '4px 4px 0 0 #1ba776ff'
                            }}>2</div>
                            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '12px' }}>AI 自动整理</h3>
                            <p style={{ color: '#4B4B4B' }}>智能识别你的意图，自动将碎片化记录转化为结构化的每日日报，让复盘毫不费力。</p>
                        </div>
                        {/* Step 3 */}
                        <div style={{ textAlign: 'center' }}>
                            <div style={{
                                width: '64px', height: '64px', background: '#fff', border: '1px solid #111', borderRadius: '50%', margin: '0 auto 24px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', fontWeight: 900, boxShadow: '4px 4px 0 0 #1ba776ff'
                            }}>3</div>
                            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '12px' }}>成长可视化</h3>
                            <p style={{ color: '#4B4B4B' }}>看着热力图一天天被点亮，用直观的数据量化你的努力，感受时间带来的复利。</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Features Grid */}
            <section id="features" style={{ padding: '100px 0', background: 'white', borderTop: '2px solid #111' }}>
                <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>
                    <div style={{ textAlign: 'center', marginBottom: '60px' }}>
                        <h2 style={{ fontSize: '3rem', fontWeight: 900, marginBottom: '16px' }}>为什么选择 Seedo?</h2>
                        <div style={{ width: '80px', height: '8px', background: '#1ba776ff', margin: '0 auto', border: '2px solid black' }} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '32px' }}>
                        {/* AI Card */}
                        <div style={{ background: '#D9C68815', padding: '40px', border: '2px solid #111', boxShadow: '6px 6px 0 0 #111' }}>
                            <div style={{
                                width: '60px', height: '60px', background: '#D9C688', border: '2px solid black',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px', boxShadow: '4px 4px 0 0 black'
                            }}>
                                <Icons.Sparkles />
                            </div>
                            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '16px' }}>AI 驱动成长</h3>
                            <p style={{ color: '#4B4B4B', fontWeight: 500, lineHeight: 1.6 }}>结合大模型。不止是总结，更能深度分析你的时间投入与情绪起伏，做你的私人成长教练。</p>
                        </div>

                        {/* Performance Card - Replaced Design Card */}
                        <div style={{ background: '#1ba776ff15', padding: '40px', border: '2px solid #111', boxShadow: '6px 6px 0 0 #111' }}>
                            <div style={{
                                width: '60px', height: '60px', background: '#1ba776ff', border: '2px solid black',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px', boxShadow: '4px 4px 0 0 black'
                            }}>
                                <Icons.Zap />
                            </div>
                            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '16px' }}>轻量极速体验</h3>
                            <p style={{ color: '#4B4B4B', fontWeight: 500, lineHeight: 1.6 }}>秒级启动，快捷键一键唤起。0 广告，0 推送，0 冗余后台。专注于记录本身，不打扰是我的温柔。</p>
                        </div>

                        {/* Privacy Card */}
                        <div style={{ background: '#CC7A7315', padding: '40px', border: '2px solid #111', boxShadow: '6px 6px 0 0 #111' }}>
                            <div style={{
                                width: '60px', height: '60px', background: '#CC7A73', border: '2px solid black',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px', boxShadow: '4px 4px 0 0 black'
                            }}>
                                <Icons.ShieldCheck />
                            </div>
                            <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '16px' }}>本地隐私堡垒</h3>
                            <p style={{ color: '#4B4B4B', fontWeight: 500, lineHeight: 1.6 }}>数据基于本地 SQLite 存储，不主动联网上传，支持全量导出。即使断网也能完整使用，安全感拉满。</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Download Section */}
            <section id="download" style={{ padding: '100px 0', textAlign: 'center' }}>
                <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>
                    <div style={{ padding: '80px 40px', background: '#EFE9DD', border: '2px solid #111', boxShadow: '6px 6px 0 0 #111' }}>
                        <h2 style={{ fontSize: 'clamp(2rem, 5vw, 3.5rem)', fontWeight: 900, marginBottom: '24px' }}>开始记录自己的成长吧~</h2>
                        <p style={{ fontSize: '1.2rem', marginBottom: '48px', color: '#4B4B4B' }}>
                            支持 Windows 10/11，轻量纯净，无广告无捆绑。
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', flexWrap: 'wrap' }}>
                            <div style={{ textAlign: 'center' }}>
                                <a href="#" style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '12px', background: '#111', color: 'white', border: '2px solid #111', padding: '16px 32px', fontWeight: 800, fontSize: '1.1rem', textDecoration: 'none', boxShadow: '4px 4px 0 0 #111', cursor: 'pointer'
                                }}>
                                    <Icons.Zap />
                                    下载 .EXE 安装包 (通用)
                                </a>
                                <p style={{ marginTop: '12px', fontSize: '0.8rem', fontWeight: 700 }}>Seedo_4.3.2_x64.exe</p>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                                <a href="#" style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '12px', background: 'white', color: '#111', border: '2px solid #111', padding: '16px 32px', fontWeight: 800, fontSize: '1.1rem', textDecoration: 'none', boxShadow: '4px 4px 0 0 #111', cursor: 'pointer'
                                }}>
                                    <Icons.Monitor />
                                    下载 .MSI 企业包 (定制)
                                </a>
                                <p style={{ marginTop: '12px', fontSize: '0.8rem', fontWeight: 700 }}>Seedo_4.3.2_x64.msi</p>
                            </div>
                        </div>

                        <div style={{ marginTop: '60px', display: 'flex', justifyContent: 'center', gap: '40px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                <span style={{ color: '#1ba776ff' }}><Icons.CheckCircle /></span>
                                开源核心
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                <span style={{ color: '#1ba776ff' }}><Icons.CheckCircle /></span>
                                本地加密
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                <span style={{ color: '#1ba776ff' }}><Icons.CheckCircle /></span>
                                秒速开启
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer style={{ padding: '60px 0', borderTop: '2px solid #111', background: 'white', textAlign: 'center' }}>
                <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>
                    <div style={{ fontWeight: 900, fontSize: '1.5rem', marginBottom: '24px' }}>SEEDO</div>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '32px', marginBottom: '32px' }}>
                        <a href="https://xhslink.com/m/9prwPCA7jsG" target="_blank" style={{ color: '#111', textDecoration: 'none', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            小红书 @Seedo
                        </a>
                        <a href="https://vanphoil.com" target="_blank" style={{ color: '#111', textDecoration: 'none', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Icons.ExternalLink /> 个人主页
                        </a>
                        <a href="https://github.com/vanphoil" target="_blank" style={{ color: '#111', textDecoration: 'none', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Icons.Github /> GitHub
                        </a>
                    </div>
                    <p style={{ color: '#4B4B4B', fontSize: '0.9rem', fontWeight: 500 }}>
                        © 2026 Seedo Studio. Designed with Love and Neubrutalism.
                    </p>
                </div>
            </footer>
        </div>
    );
};

export default App;
