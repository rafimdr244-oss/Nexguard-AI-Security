import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
);

export function getChartColors(isDark: boolean) {
  return {
    grid: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)',
    tick: isDark ? '#94A3B8' : '#64748B',
    tooltipBg: isDark ? 'rgba(11, 18, 34, 0.96)' : 'rgba(255, 255, 255, 0.96)',
    tooltipTitle: isDark ? '#F8FAFC' : '#0F172A',
    tooltipBody: isDark ? '#CBD5E1' : '#334155',
    tooltipBorder: isDark ? 'rgba(6, 182, 212, 0.35)' : 'rgba(148, 163, 184, 0.3)',
  };
}
