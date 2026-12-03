import React from 'react';
import { Box, Camera, Circle, Crown, Diamond } from 'lucide-react';
import { PLATFORM_SPECS, type PlatformId } from '../types/studio';

interface PlatformsBarProps {
  activePlatform: PlatformId;
  onSelectPlatform: (platform: PlatformId) => void;
}

const PLATFORM_THEME: Record<
  PlatformId,
  {
    iconColor: string;
    activeBg: string;
    activeBorder: string;
  }
> = {
  General: {
    iconColor: '#818cf8',
    activeBg: '#1e2250',
    activeBorder: '#6366f1',
  },
  AdobeStock: {
    iconColor: '#c084fc',
    activeBg: '#32174d',
    activeBorder: '#a855f7',
  },
  Magnific: {
    iconColor: '#facc15',
    activeBg: '#423208',
    activeBorder: '#eab308',
  },
  Shutterstock: {
    iconColor: '#3b82f6',
    activeBg: '#132952',
    activeBorder: '#3b82f6',
  },
  Vecteezy: {
    iconColor: '#f97316',
    activeBg: '#471f09',
    activeBorder: '#f97316',
  },
  Depositphotos: {
    iconColor: '#3b82f6',
    activeBg: '#122b59',
    activeBorder: '#3b82f6',
  },
  '123RF': {
    iconColor: '#c084fc',
    activeBg: '#31164a',
    activeBorder: '#a855f7',
  },
  Dreamstime: {
    iconColor: '#22c55e',
    activeBg: '#0c3520',
    activeBorder: '#22c55e',
  },
};

function PlatformIcon({ id, color }: { id: PlatformId; color: string }) {
  switch (id) {
    case 'General':
      return <Circle className="h-4 w-4 shrink-0 stroke-[2]" style={{ color }} />;
    case 'AdobeStock':
      return (
        <span
          className="font-sans text-[13px] font-black leading-none tracking-tight"
          style={{ color }}
        >
          St
        </span>
      );
    case 'Magnific':
      return <Crown className="h-4 w-4 shrink-0 stroke-[2]" style={{ color }} />;
    case 'Shutterstock':
      return <Camera className="h-4 w-4 shrink-0 stroke-[2]" style={{ color }} />;
    case 'Vecteezy':
    case 'Depositphotos':
      return <Diamond className="h-4 w-4 shrink-0 stroke-[2]" style={{ color }} />;
    case '123RF':
      return <Box className="h-4 w-4 shrink-0 stroke-[2]" style={{ color }} />;
    case 'Dreamstime':
      return <Circle className="h-4 w-4 shrink-0 stroke-[2]" style={{ color }} />;
  }
}

export function PlatformsBar({
  activePlatform,
  onSelectPlatform,
}: PlatformsBarProps) {
  return (
    <section className="w-full max-w-[1060px] border-b border-[#06b6d4] pb-3.5">
      <div className="mb-3 text-center text-[13px] font-bold tracking-[0.06em] text-[#22d3ee]">
        PLATFORMS
      </div>

      <div className="studio-scrollbar flex flex-nowrap items-center justify-start gap-1.5 overflow-x-auto pb-0.5 lg:justify-center">
        {PLATFORM_SPECS.map((platform) => {
          const isActive = platform.id === activePlatform;
          const theme = PLATFORM_THEME[platform.id];
          return (
            <button
              key={platform.id}
              type="button"
              onClick={() => onSelectPlatform(platform.id)}
              title={`${platform.label} CSV: ${platform.csvHeaders.join(', ')}`}
              style={
                isActive
                  ? {
                      backgroundColor: theme.activeBg,
                      borderColor: theme.activeBorder,
                    }
                  : undefined
              }
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition duration-150 ${
                isActive
                  ? 'text-[#f8fafc] shadow-[0_0_12px_rgba(0,0,0,0.35)]'
                  : 'border-white/[0.06] bg-[#121722] text-[#e2e8f0] hover:border-white/20 hover:bg-[#182030]'
              }`}
            >
              <PlatformIcon id={platform.id} color={theme.iconColor} />
              <span>{platform.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
