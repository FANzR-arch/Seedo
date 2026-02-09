function Group() {
  return (
    <div className="absolute contents left-[10px] top-[132.21px]">
      <div className="absolute bg-[#a7f3d0] border border-black border-solid h-[39.558px] left-[11px] top-[133.21px] w-[67.395px]" />
      <div className="absolute bg-[#bfdbfe] border border-black border-solid h-[39.558px] left-[11px] top-[185.95px] w-[67.395px]" />
      <div className="absolute bg-[#cbd5e1] border border-black border-solid h-[39.558px] left-[11px] top-[238.7px] w-[67.395px]" />
      <div className="absolute bg-[#fbcfe8] border border-black border-solid h-[39.558px] left-[91.58px] top-[133.21px] w-[65.93px]" />
      <div className="absolute bg-[#fef3c7] border border-black border-solid h-[39.558px] left-[91.58px] top-[185.95px] w-[65.93px]" />
      <div className="absolute bg-[#d8b4fe] border border-black border-solid h-[39.558px] left-[91.58px] top-[238.7px] w-[65.93px]" />
      <div className="absolute bg-[#fde68a] border border-black border-solid h-[39.558px] left-[170.7px] top-[133.21px] w-[67.395px]" />
      <div className="absolute bg-[#e0e7ff] border border-black border-solid h-[39.558px] left-[170.7px] top-[185.95px] w-[67.395px]" />
      <div className="absolute bg-[#c4b5fd] border border-black border-solid h-[39.558px] left-[170.7px] top-[238.7px] w-[67.395px]" />
    </div>
  );
}

export default function Frame() {
  return (
    <div className="bg-[#f5f1e8] border border-black border-solid relative shadow-[3px_3px_0px_0px_black] size-full">
      <p className="absolute font-['PingFang_SC:Heavy',sans-serif] h-[21px] leading-[normal] left-[10px] not-italic text-[15px] text-black top-[15px] w-[108px] whitespace-pre-wrap">刚才去哪了？</p>
      <div className="absolute bg-white border border-black border-solid h-[38px] left-[10px] shadow-[2px_2px_0px_0px_black] top-[56px] w-[227px]" />
      <p className="absolute font-['PingFang_SC:Regular',sans-serif] h-[20px] leading-[normal] left-[39px] not-italic text-[15px] text-black top-[65px] w-[91px] whitespace-pre-wrap">刚才离开了</p>
      <p className="absolute font-['PingFang_SC:Heavy',sans-serif] h-[20px] leading-[normal] left-[148px] not-italic text-[15px] text-black top-[65px] w-[60px] whitespace-pre-wrap">45 min</p>
      <div className="absolute bg-[#f1f1f1] border border-black border-solid h-[37px] left-[10px] shadow-[2px_2px_0px_0px_black] top-[293px] w-[227px]" />
      <div className="absolute bg-white h-[3px] left-[10px] top-[115px] w-[227px]" />
      <div className="absolute bg-[#989898] h-[3px] left-[10px] top-[115px] w-[147px]" />
      <Group />
      <p className="-translate-x-1/2 absolute font-['PingFang_SC:Regular',sans-serif] h-[21px] leading-[normal] left-[123.5px] not-italic text-[14px] text-black text-center top-[301px] w-[59px] whitespace-pre-wrap">跳过记录</p>
      <div className="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col font-['PingFang_SC:Medium',sans-serif] h-[16px] justify-center leading-[0] left-[57px] not-italic text-[11px] text-black text-center top-[152px] w-[24px]">
        <p className="leading-[normal] whitespace-pre-wrap">休息</p>
      </div>
      <div className="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col font-['PingFang_SC:Regular',sans-serif] h-[16px] justify-center leading-[0] left-[31px] not-italic text-[13px] text-black text-center top-[152px] w-[24px]">
        <p className="leading-[normal] whitespace-pre-wrap">🚌</p>
      </div>
    </div>
  );
}