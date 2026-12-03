import React from 'react';

export function BkashIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-[1px] shadow-[0_4px_12px_rgba(226,19,110,0.38)] ${className}`}
    >
      <img
        src="/assets/aistudio/image_929e4234.png"
        alt="bKash"
        className="h-full w-full rounded-full object-cover"
      />
    </span>
  );
}

export function NagadIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-[2px] shadow-[0_4px_12px_rgba(242,92,25,0.4)] ${className}`}
    >
      <img
        src="/assets/aistudio/image_a851b9a8.png"
        alt="Nagad"
        className="h-full w-full rounded-full object-contain"
      />
    </span>
  );
}
