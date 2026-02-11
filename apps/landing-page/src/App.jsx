import React from 'react';
import { motion } from 'framer-motion';
import {
    Download,
    Sparkles,
    ShieldCheck,
    Layout,
    ArrowRight,
    Monitor,
    Zap,
    CheckCircle2
} from 'lucide-react';

const App = () => {
    return (
        <div className="landing-page">
            {/* Navigation */}
            <nav style={{ padding: '24px 0', borderBottom: '2px solid var(--border-color)', background: 'white' }}>
                <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                            width: '40px',
                            height: '40px',
                            border: '2px solid var(--border-color)',
                            background: 'var(--accent-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 900,
                            fontSize: '1.2rem',
                            boxShadow: '3px 3px 0 0 var(--border-color)'
                        }}>S</div>
                        <span style={{ fontWeight: 900, fontSize: '1.5rem', letterSpacing: '-0.02em' }}>SEEDO</span>
                    </div>
                    <div style={{ display: 'flex', gap: '32px', fontWeight: 700 }}>
                        <a href="#features" style={{ textDecoration: 'none', color: 'var(--text-main)' }}>功能</a>
                        <a href="#download" style={{ textDecoration: 'none', color: 'var(--text-main)' }}>下载</a>
                    </div>
                </div>
            </nav>

            {/* Hero Section */}
            <section style={{ padding: '80px 0', textAlign: 'center' }}>
                <div className="container">
                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.6 }}
                    >
                        <div className="brutalist-badge" style={{ marginBottom: '24px', background: 'var(--yellow-main)' }}>
                            v4.3.2 现在可用
                        </div>
                        <h1 style={{
                            fontSize: 'clamp(3rem, 8vw, 5rem)',
                            fontWeight: 900,
                            lineHeight: 1,
                            marginBottom: '24px',
                            letterSpacing: '-0.04em'
                        }}>
                            让每一颗时间种子<br />
                            <span style={{ color: 'var(--red-main)', WebkitTextStroke: '2px var(--border-color)' }}>都开出花来</span>
                        </h1>
                        <p style={{
                            fontSize: '1.25rem',
                            maxWidth: '600px',
                            margin: '0 auto 40px',
                            color: 'var(--text-dim)',
                            fontWeight: 500
                        }}>
                            基于新野性主义设计的极简时间记录与 AI 复盘工具。<br />
                            专注成长，让记录不再感性，让复盘更有深度。
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', flexWrap: 'wrap' }}>
                            <a href="#download" className="brutalist-btn">
                                <Download size={20} />
                                免费下载 Seedo
                            </a>
                            <a href="https://xhslink.com/m/9prwPCA7jsG" target="_blank" className="brutalist-btn" style={{ background: 'white' }}>
                                查看演示视频
                            </a>
                        </div>
                    </motion.div>

                    {/* Mockup Placeholder */}
                    <motion.div
                        initial={{ y: 100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.3, duration: 0.8 }}
                        style={{
                            marginTop: '80px',
                            padding: '12px',
                            background: 'white',
                            border: '3px solid var(--border-color)',
                            boxShadow: '15px 15px 0 0 var(--border-color)',
                            borderRadius: '2px',
                            overflow: 'hidden'
                        }}
                    >
                        <div style={{
                            width: '100%',
                            height: '500px',
                            background: '#f8f9fa',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            position: 'relative'
                        }}>
                            <Monitor size={100} strokeWidth={1} color="#ddd" />
                            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', padding: '24px' }}>
                                {/* Fake UI Sketch */}
                                <div style={{ width: '200px', height: '100%', borderRight: '1px solid #eee' }} />
                                <div style={{ position: 'absolute', top: '40px', left: '240px', right: '40px' }}>
                                    <div style={{ height: '40px', width: '300px', background: '#eee', marginBottom: '24px' }} />
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
                                        {[1, 2, 3].map(i => <div key={i} style={{ height: '120px', background: 'white', border: '2px solid #eee' }} />)}
                                    </div>
                                </div>
                            </div>
                            <div style={{ position: 'absolute', fontWeight: 900, color: '#ccc', fontSize: '2rem' }}>APP UI PREVIEW</div>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Features Grid */}
            <section id="features" style={{ padding: '100px 0', background: 'white', borderTop: '2px solid var(--border-color)' }}>
                <div className="container">
                    <div style={{ textAlign: 'center', marginBottom: '60px' }}>
                        <h2 style={{ fontSize: '3rem', fontWeight: 900, marginBottom: '16px' }}>为什么选择 Seedo?</h2>
                        <div style={{ width: '80px', height: '8px', background: 'var(--accent-primary)', margin: '0 auto', border: '2px solid black' }} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '32px' }}>
                        {[
                            {
                                icon: <Sparkles size={32} />,
                                title: "AI 深度复盘",
                                desc: "集成豆包、DeepSeek 等顶级大厂模型，将琐碎的记录一键转化为有洞察力的复盘摘要。",
                                color: 'var(--yellow-main)'
                            },
                            {
                                icon: <Layout size={32} />,
                                title: "新野性主义审美",
                                desc: "抛弃平庸的极简，拥抱有个性的 Neubrutalism。粗边框、高亮色，让每次记录都心情愉悦。",
                                color: 'var(--accent-primary)'
                            },
                            {
                                icon: <ShieldCheck size={32} />,
                                title: "离线隐私优先",
                                desc: "数据存于本地 SQLite，不主动上传。你的时间隐私由你掌控，我们只提供记录的工具。",
                                color: 'var(--red-main)'
                            }
                        ].map((feat, idx) => (
                            <motion.div
                                key={idx}
                                whileHover={{ y: -8 }}
                                className="brutalist-card"
                                style={{ padding: '40px', background: feat.color + '15' }}
                            >
                                <div style={{
                                    width: '60px',
                                    height: '60px',
                                    background: feat.color,
                                    border: '2px solid black',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginBottom: '24px',
                                    boxShadow: '4px 4px 0 0 black'
                                }}>
                                    {feat.icon}
                                </div>
                                <h3 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '16px' }}>{feat.title}</h3>
                                <p style={{ color: 'var(--text-dim)', fontWeight: 500 }}>{feat.desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Download Section */}
            <section id="download" style={{ padding: '100px 0', textAlign: 'center' }}>
                <div className="container">
                    <div className="brutalist-card" style={{ padding: '80px 40px', background: 'var(--bg-tertiary)' }}>
                        <h2 style={{ fontSize: '3.5rem', fontWeight: 900, marginBottom: '24px' }}>准备好开始播种了吗？</h2>
                        <p style={{ fontSize: '1.2rem', marginBottom: '48px', color: 'var(--text-dim)' }}>
                            支持 Windows 10/11，轻量纯净，无广告无捆绑。
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', flexWrap: 'wrap' }}>
                            <div style={{ textAlign: 'center' }}>
                                <button className="brutalist-btn" style={{ padding: '20px 40px', background: 'var(--text-main)', color: 'white' }}>
                                    <Zap size={20} />
                                    下载 .EXE 安装包 (通用)
                                </button>
                                <p style={{ marginTop: '12px', fontSize: '0.8rem', fontWeight: 700 }}>Seedo_4.3.2_x64.exe</p>
                            </div>
                            <div style={{ textAlign: 'center' }}>
                                <button className="brutalist-btn" style={{ padding: '20px 40px', background: 'white' }}>
                                    <Monitor size={20} />
                                    下载 .MSI 企业包 (定制)
                                </button>
                                <p style={{ marginTop: '12px', fontSize: '0.8rem', fontWeight: 700 }}>Seedo_4.3.2_x64.msi</p>
                            </div>
                        </div>

                        <div style={{ marginTop: '60px', display: 'flex', justifyContent: 'center', gap: '40px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                <CheckCircle2 color="var(--accent-primary)" size={20} />
                                开源核心
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                <CheckCircle2 color="var(--accent-primary)" size={20} />
                                本地加密
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
                                <CheckCircle2 color="var(--accent-primary)" size={20} />
                                秒速开启
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer style={{ padding: '60px 0', borderTop: '2px solid var(--border-color)', background: 'white', textAlign: 'center' }}>
                <div className="container">
                    <div style={{ fontWeight: 900, fontSize: '1.5rem', marginBottom: '24px' }}>SEEDO</div>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', marginBottom: '32px' }}>
                        <a href="https://xhslink.com/m/9prwPCA7jsG" target="_blank" style={{ color: 'var(--text-main)', textDecoration: 'none', fontWeight: 700 }}>小红书 @Seedo</a>
                        <a href="#" style={{ color: 'var(--text-main)', textDecoration: 'none', fontWeight: 700 }}>个人主页</a>
                        <a href="#" style={{ color: 'var(--text-main)', textDecoration: 'none', fontWeight: 700 }}>GitHub</a>
                    </div>
                    <p style={{ color: 'var(--text-dim)', fontSize: '0.9rem', fontWeight: 500 }}>
                        © 2026 Seedo Studio. Designed with Love and Neubrutalism.
                    </p>
                </div>
            </footer>
        </div>
    );
};

export default App;
