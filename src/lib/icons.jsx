import { Calendar, PenLine, Star, User, Shield, Trophy, ClipboardList, Globe, Tv, Scale, Target, Stethoscope, BarChart3, RefreshCw, Info, Bell, Menu, Dribbble, ArrowRight } from "lucide-react";

export const navIcon = (id) => {
  const m = { hoy: Calendar, home: PenLine, favoritos: Star, jugadoras: User, equipos: Shield, ligas: Trophy, cuerpo_tecnico: ClipboardList, ranking_fiba: Globe, partidos: Tv, comparar: Scale, quiniela: Target };
  return m[id] || null;
};

export const Icon = ({ name, size = 16, ...rest }) => {
  const m = { calidad: Stethoscope, analytics: BarChart3, info: Info, reload: RefreshCw, bell: Bell, menu: Menu };
  const C = m[name];
  return C ? <C size={size} {...rest} /> : null;
};

export { Calendar, PenLine, Star, User, Shield, Trophy, ClipboardList, Globe, Tv, Scale, Target, Stethoscope, BarChart3, RefreshCw, Info, Bell, Menu, Dribbble, ArrowRight };
