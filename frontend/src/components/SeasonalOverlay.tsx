import React, { useEffect, useRef, useState } from 'react';
import { CloudRain, Eye, EyeOff, Snowflake, Sparkles, Sun, Wind, X } from 'lucide-react';
import { api } from '../api/client';
import type { SeasonalThemeConfig, SeasonType } from '../types';

interface Particle {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  opacity: number;
  angle: number;
  angularSpeed: number;
  size?: number;
  color?: string;
  length?: number;
}

export const SeasonalOverlay: React.FC = () => {
  const [theme, setTheme] = useState<SeasonalThemeConfig | null>(null);
  const [userMuted, setUserMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nexus_weather_muted') === 'true';
    } catch {
      return false;
    }
  });
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('nexus_weather_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Fetch seasonal theme configuration
  useEffect(() => {
    let active = true;
    const fetchTheme = async () => {
      try {
        const res = await api.get('/v1/theme');
        if (active && res.data?.data?.theme) {
          setTheme(res.data.data.theme);
        }
      } catch {
        // Fallback default if offline
        const month = new Date().getMonth();
        const auto = (month === 11 || month === 0 || month === 1) ? 'winter' : 'autumn';
        if (active) {
          setTheme({
            season: 'auto',
            effectiveSeason: auto,
            enabled: true,
            intensity: 'moderate',
            bannerMessage: '❄️ Winter Campus Edition Active',
            updatedAt: new Date().toISOString(),
            updatedBy: 'fallback',
          });
        }
      }
    };

    fetchTheme();
    // Poll theme config every 30s to detect live changes from developer portal
    const interval = window.setInterval(fetchTheme, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const effectiveSeason = theme?.effectiveSeason || 'off';
  const isEnabled = Boolean(theme?.enabled && effectiveSeason !== 'off' && !userMuted);

  // Canvas particle animation
  useEffect(() => {
    if (!isEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const countMultiplier =
      theme?.intensity === 'heavy' ? 1.5 : theme?.intensity === 'light' ? 0.5 : 1;

    // Initialize particles depending on current season
    const particles: Particle[] = [];
    const baseCount =
      effectiveSeason === 'winter' ? 55 :
      effectiveSeason === 'rainy' ? 75 :
      effectiveSeason === 'summer' ? 35 :
      effectiveSeason === 'spring' ? 35 :
      effectiveSeason === 'autumn' ? 30 : 0;

    const particleCount = Math.floor(baseCount * countMultiplier);

    for (let i = 0; i < particleCount; i++) {
      if (effectiveSeason === 'winter') {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 3 + 1.2,
          speedY: Math.random() * 1.5 + 0.6,
          speedX: Math.random() * 0.8 - 0.4,
          opacity: Math.random() * 0.6 + 0.3,
          angle: Math.random() * Math.PI * 2,
          angularSpeed: Math.random() * 0.02 + 0.01,
        });
      } else if (effectiveSeason === 'rainy') {
        particles.push({
          x: Math.random() * (width + 200) - 100,
          y: Math.random() * height,
          radius: 1,
          length: Math.random() * 18 + 12,
          speedY: Math.random() * 8 + 12,
          speedX: -2.5,
          opacity: Math.random() * 0.35 + 0.2,
          angle: 0,
          angularSpeed: 0,
        });
      } else if (effectiveSeason === 'summer') {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 3.5 + 1.5,
          speedY: -(Math.random() * 0.8 + 0.2),
          speedX: Math.random() * 0.6 - 0.3,
          opacity: Math.random() * 0.4 + 0.2,
          angle: Math.random() * Math.PI * 2,
          angularSpeed: Math.random() * 0.03 + 0.01,
          color: Math.random() > 0.5 ? 'rgba(251, 191, 36, ' : 'rgba(245, 158, 11, ',
        });
      } else if (effectiveSeason === 'spring') {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 4 + 2,
          speedY: Math.random() * 1.2 + 0.6,
          speedX: Math.random() * 1.2 - 0.2,
          opacity: Math.random() * 0.5 + 0.35,
          angle: Math.random() * Math.PI * 2,
          angularSpeed: Math.random() * 0.03 + 0.01,
          color: 'rgba(244, 114, 182, ',
        });
      } else if (effectiveSeason === 'autumn') {
        const colors = [
          'rgba(234, 88, 12, ',
          'rgba(217, 119, 6, ',
          'rgba(180, 83, 9, ',
        ];
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 5 + 3,
          speedY: Math.random() * 1.4 + 0.7,
          speedX: Math.random() * 1.5 - 0.5,
          opacity: Math.random() * 0.6 + 0.3,
          angle: Math.random() * Math.PI * 2,
          angularSpeed: Math.random() * 0.04 - 0.02,
          color: colors[Math.floor(Math.random() * colors.length)],
        });
      }
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (effectiveSeason === 'winter') {
          // Snowflakes
          p.angle += p.angularSpeed;
          p.y += p.speedY;
          p.x += Math.sin(p.angle) * 0.8 + p.speedX;

          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x > width + 10) p.x = -10;
          if (p.x < -10) p.x = width + 10;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.opacity})`;
          ctx.fill();
        } else if (effectiveSeason === 'rainy') {
          // Rain streaks
          p.y += p.speedY;
          p.x += p.speedX;

          if (p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * (width + 200) - 100;
          }

          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.speedX * 2, p.y + (p.length || 15));
          ctx.strokeStyle = `rgba(147, 197, 253, ${p.opacity})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (effectiveSeason === 'summer') {
          // Golden floating sun motes
          p.y += p.speedY;
          p.x += p.speedX;
          p.angle += p.angularSpeed;

          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius + Math.sin(p.angle) * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = `${p.color || 'rgba(251, 191, 36, '}${p.opacity})`;
          ctx.fill();
        } else if (effectiveSeason === 'spring') {
          // Cherry blossom petals
          p.y += p.speedY;
          p.x += Math.sin(p.angle) * 1.2 + p.speedX;
          p.angle += p.angularSpeed;

          if (p.y > height + 15) {
            p.y = -15;
            p.x = Math.random() * width;
          }

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.radius, p.radius * 0.6, 0, 0, Math.PI * 2);
          ctx.fillStyle = `${p.color || 'rgba(244, 114, 182, '}${p.opacity})`;
          ctx.fill();
          ctx.restore();
        } else if (effectiveSeason === 'autumn') {
          // Autumn leaves
          p.y += p.speedY;
          p.x += Math.cos(p.angle) * 1.5 + p.speedX;
          p.angle += p.angularSpeed;

          if (p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * width;
          }

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.radius, p.radius * 0.5, 0, 0, Math.PI * 2);
          ctx.fillStyle = `${p.color || 'rgba(234, 88, 12, '}${p.opacity})`;
          ctx.fill();
          ctx.restore();
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', onResize);
    };
  }, [isEnabled, effectiveSeason, theme?.intensity]);

  const toggleMute = () => {
    const next = !userMuted;
    setUserMuted(next);
    try {
      localStorage.setItem('nexus_weather_muted', String(next));
    } catch {}
  };

  const dismissBanner = () => {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem('nexus_weather_banner_dismissed', 'true');
    } catch {}
  };

  if (!theme || effectiveSeason === 'off') {
    return null;
  }

  const seasonIcons: Record<string, any> = {
    winter: Snowflake,
    rainy: CloudRain,
    summer: Sun,
    spring: Sparkles,
    autumn: Wind,
  };

  const SeasonIcon = seasonIcons[effectiveSeason] || Sparkles;

  const seasonLabels: Record<string, string> = {
    winter: 'Winter Snow Active',
    rainy: 'Monsoon Rain Active',
    summer: 'Summer Season Active',
    spring: 'Spring Petals Active',
    autumn: 'Autumn Foliage Active',
  };

  return (
    <>
      {/* Full-screen particle canvas */}
      {isEnabled && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-30 overflow-hidden"
        />
      )}

      {/* Optional Festive Seasonal Banner */}
      {theme.bannerMessage && !bannerDismissed && (
        <div
          role="region"
          aria-label="Seasonal announcement"
          className="sticky top-0 z-50 bg-gradient-to-r from-indigo-900/90 via-slate-900/95 to-indigo-950/90 text-white backdrop-blur-md border-b border-indigo-500/20 px-4 py-1.5 text-xs font-medium flex items-center justify-between shadow-sm"
        >
          <div className="mx-auto flex items-center gap-2">
            <SeasonIcon className="h-3.5 w-3.5 text-indigo-400 animate-pulse" />
            <span>{theme.bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dismiss seasonal banner"
            className="text-slate-400 hover:text-white p-1 rounded transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Floating subtle weather control pill */}
      <div className="fixed bottom-4 left-4 z-40 hidden sm:flex items-center gap-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-full px-3 py-1 shadow-lg text-xs font-medium text-slate-700 dark:text-slate-300">
        <SeasonIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
        <span>{seasonLabels[effectiveSeason] || 'Seasonal Theme'}</span>
        <button
          type="button"
          onClick={toggleMute}
          title={userMuted ? 'Turn weather effects back on' : 'Pause weather animation'}
          className="ml-1 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors rounded-full"
        >
          {userMuted ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
        </button>
      </div>
    </>
  );
};
