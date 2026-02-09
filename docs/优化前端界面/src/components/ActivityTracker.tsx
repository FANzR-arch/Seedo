import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Clock, SkipForward } from 'lucide-react';

// Color palette from the Figma design
const colors = {
  bg: '#f5f1e8',
  items: [
    { color: '#a7f3d0', icon: '🚌', label: '休息', id: 'rest' },
    { color: '#fbcfe8', icon: '', label: '', id: '2' },
    { color: '#fde68a', icon: '', label: '', id: '3' },
    { color: '#bfdbfe', icon: '', label: '', id: '4' },
    { color: '#fef3c7', icon: '', label: '', id: '5' },
    { color: '#e0e7ff', icon: '', label: '', id: '6' },
    { color: '#cbd5e1', icon: '', label: '', id: '7' },
    { color: '#d8b4fe', icon: '', label: '', id: '8' },
    { color: '#c4b5fd', icon: '', label: '', id: '9' },
  ]
};

const BrutalCard = ({ children, className = "", onClick }: { children: React.ReactNode, className?: string, onClick?: () => void }) => {
  return (
    <div 
      className={`border border-black bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] ${className}`}
      onClick={onClick}
    >
      {children}
    </div>
  );
};

const ActivityItem = ({ item, isSelected, onClick }: { item: typeof colors.items[0], isSelected: boolean, onClick: () => void }) => {
  return (
    <motion.button
      whileHover={{ scale: 1.02, x: -1, y: -1, boxShadow: "4px 4px 0px 0px rgba(0,0,0,1)" }}
      whileTap={{ scale: 0.98, x: 1, y: 1, boxShadow: "1px 1px 0px 0px rgba(0,0,0,1)" }}
      className={`
        relative flex flex-col items-center justify-center
        aspect-[1.5] w-full
        border border-black
        cursor-pointer
        transition-all duration-200
        ${isSelected ? 'shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] translate-x-[2px] translate-y-[2px]' : 'shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]'}
      `}
      style={{ backgroundColor: item.color }}
      onClick={onClick}
    >
      {item.icon && <span className="text-2xl mb-1">{item.icon}</span>}
      {item.label && <span className="font-medium text-xs text-black">{item.label}</span>}
    </motion.button>
  );
};

export function ActivityTracker() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-100 p-4">
      <div 
        className="w-full max-w-[360px] min-h-[600px] p-6 flex flex-col gap-6 relative"
        style={{ backgroundColor: colors.bg }}
      >
        {/* Main Border for the phone frame effect (optional, but matches design's container style) */}
        <div className="absolute inset-0 border-2 border-black pointer-events-none shadow-[5px_5px_0px_0px_rgba(0,0,0,1)]" />

        <div className="relative z-10 flex flex-col h-full">
          {/* Header */}
          <header className="mb-4">
            <h1 className="text-xl font-bold text-black tracking-tight">刚才去哪了？</h1>
          </header>

          {/* Status Box */}
          <BrutalCard className="p-4 flex items-center justify-between mb-8">
            <span className="text-gray-700 font-medium">刚才离开了</span>
            <div className="flex items-center gap-2 font-black text-lg">
              <Clock className="w-5 h-5" strokeWidth={2.5} />
              <span>45 min</span>
            </div>
          </BrutalCard>

          {/* Progress Bar */}
          <div className="w-full h-1 bg-white mb-8 flex">
            <div className="h-full bg-gray-400 w-[65%]" />
            <div className="h-full bg-white w-[35%]" />
          </div>

          {/* Grid */}
          <div className="grid grid-cols-3 gap-4 mb-auto">
            {colors.items.map((item) => (
              <ActivityItem 
                key={item.id} 
                item={item} 
                isSelected={selectedId === item.id}
                onClick={() => setSelectedId(item.id)}
              />
            ))}
          </div>

          {/* Footer Action */}
          <div className="mt-8">
            <motion.button
              whileHover={{ scale: 1.01, y: -1, boxShadow: "4px 4px 0px 0px rgba(0,0,0,1)" }}
              whileTap={{ scale: 0.99, y: 1, boxShadow: "1px 1px 0px 0px rgba(0,0,0,1)" }}
              className="w-full border border-black bg-[#f1f1f1] h-12 flex items-center justify-center gap-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] font-medium text-gray-800"
            >
              <span>跳过记录</span>
              <SkipForward className="w-4 h-4" />
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}
