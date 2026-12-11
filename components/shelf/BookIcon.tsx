import {
  Atom,
  BookOpen,
  Calculator,
  ChartNoAxesColumn,
  Code2,
  Cog,
  Cpu,
  Disc3,
  Droplets,
  FlaskConical,
  Globe2,
  Heart,
  Leaf,
  PencilRuler,
  Scale,
  Settings2,
  Wrench,
  Zap,
  CircleDot,
  Gauge,
  type LucideIcon,
} from "lucide-react";
import type { BookIcon as BookIconName } from "@/lib/shelf/types";

const ICONS: Record<BookIconName, LucideIcon> = {
  gear: Cog,
  clutch: Disc3,
  brake: CircleDot,
  engine: Gauge,
  wheel: Settings2,
  bolt: Zap,
  flask: FlaskConical,
  calc: Calculator,
  book: BookOpen,
  code: Code2,
  leaf: Leaf,
  heart: Heart,
  atom: Atom,
  chart: ChartNoAxesColumn,
  globe: Globe2,
  pencil: PencilRuler,
  cpu: Cpu,
  wrench: Wrench,
  drop: Droplets,
  scale: Scale,
};

export function BookGlyph({ name, className, strokeWidth = 1.6 }: { name: BookIconName; className?: string; strokeWidth?: number }) {
  const Icon = ICONS[name] ?? BookOpen;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}
