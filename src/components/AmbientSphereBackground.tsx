import React from 'react';

export function AmbientSphereBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 30%, #17213b 0%, #0d1426 58%, #080d1a 100%)',
      }}
    >
      {/* Top-right large cyan-blue glowing sphere (matches Image 6) */}
      <div className="studio-sphere-1 absolute -top-[42px] right-[16%] h-[220px] w-[220px] rounded-full opacity-85 sm:right-[26%] sm:h-[245px] sm:w-[245px]" />

      {/* Bottom-left lavender-pink glowing sphere (matches Image 6) */}
      <div className="studio-sphere-2 absolute bottom-[10%] left-[8%] h-[135px] w-[135px] rounded-full opacity-85 sm:left-[24%] sm:h-[150px] sm:w-[150px]" />

      {/* Bottom-center-left smaller deep blue sphere (matches Image 6) */}
      <div className="studio-sphere-4 absolute -bottom-[48px] left-[28%] h-[135px] w-[135px] rounded-full opacity-75 sm:left-[33%] sm:h-[145px] sm:w-[145px]" />

      {/* Bottom-right vibrant violet-purple glowing sphere (matches Image 6) */}
      <div className="studio-sphere-3 absolute right-[8%] bottom-[8%] h-[155px] w-[155px] rounded-full opacity-85 sm:right-[23%] sm:h-[168px] sm:w-[168px]" />
    </div>
  );
}
