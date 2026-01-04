/*
[INPUT]  ：React, App.jsx, index.css
[OUTPUT] ：DOM Render Root
[POS]    ：渲染进程入口文件
*/
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
// Local Bundled Fonts
import '@fontsource/jetbrains-mono'
import '@fontsource/noto-sans-sc'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
