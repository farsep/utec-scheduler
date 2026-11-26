import type { Course, Section, DayOfWeek, Session, SessionType, Conflict } from '../types/schedule';

export const DAYS: DayOfWeek[] = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];

export const DAY_NAMES: Record<DayOfWeek, string> = {
  Lun: 'Lunes',
  Mar: 'Martes',
  Mie: 'Miércoles',
  Jue: 'Jueves',
  Vie: 'Viernes',
  Sab: 'Sábado'
};

export const CONTRAST_COURSE_COLORS = [
  '#2563eb', // 0: Vivid Royal Blue
  '#dc2626', // 1: Crimson Red
  '#059669', // 2: Emerald Green
  '#d97706', // 3: Golden Amber
  '#7c3aed', // 4: Rich Purple
  '#ea580c', // 5: Vibrant Tangerine
  '#0891b2', // 6: Deep Cyan / Ocean
  '#db2777', // 7: Hot Pink
  '#65a30d', // 8: Vivid Lime
  '#4f46e5', // 9: Electric Indigo
  '#c026d3', // 10: Bright Magenta
  '#0d9488', // 11: Dark Teal
  '#b45309', // 12: Warm Bronze
  '#9333ea', // 13: Violet Orchid
  '#e11d48', // 14: Deep Rose
  '#0284c7', // 15: Sky Blue
  '#16a34a', // 16: Spring Green
  '#ca8a04', // 17: Rich Ochre
  '#475569', // 18: Slate Steel
  '#be123c', // 19: Ruby Wine
];

export const COLOR_PALETTES = CONTRAST_COURSE_COLORS.map(color => ({
  bg: color,
  border: `${color}cc`,
  text: '#ffffff',
  gradient: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`
}));

/**
 * Normalizes string removing accents, diacritics, and converting to lower case for search
 */
export function normalizeString(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const PREFIX_COLORS: Record<string, string> = {
  CS: '#2563eb', // Computer Science - Electric Blue
  CC: '#0284c7', // Departamento Académico de Ciencias - Vivid Cyan
  MA: '#7c3aed', // Matemáticas - Rich Purple
  HH: '#db2777', // Humanidades - Hot Pink
  GH: '#e11d48', // Gestión y Humanidades - Deep Rose
  PI: '#d97706', // Proyectos Interdisciplinarios - Golden Amber
  IN: '#059669', // Ingeniería Industrial - Emerald Green
  ME: '#dc2626', // Mecatrónica / Mecánica - Crimson Red
  AM: '#65a30d', // Ambiental - Vivid Lime
  EL: '#4f46e5', // Electrónica - Electric Indigo
  SI: '#0d9488', // Sistemas - Dark Teal
  CB: '#0891b2', // Ciencias Básicas - Ocean Cyan
  EN: '#ea580c', // Energía - Tangerine Orange
  IE: '#1e40af', // Ing. Electrónica e Informática - Deep Navy Blue
  DB: '#9333ea', // Data & Business - Violet Orchid
  AD: '#b45309', // Administración - Warm Bronze
  FI: '#06b6d4', // Física - Bright Cyan
  QU: '#16a34a', // Química - Spring Jade Green
  BIO: '#c026d3', // Bioingeniería - Bright Magenta
  BI: '#c026d3', // Bioingeniería
  CIV: '#c2410c', // Ingeniería Civil - Terracotta
  CI: '#c2410c', // Civil
  MIN: '#475569', // Minería - Slate
  MI: '#475569', // Minería
  ID: '#be123c', // Idiomas / Inglés - Ruby
  PR: '#ca8a04', // Prácticas Preprofesionales - Ochre
};

export function getCoursePrefix(courseCode: string): string {
  if (!courseCode) return '';
  const match = courseCode.trim().match(/^([A-Za-z]+)/);
  return match ? match[1].toUpperCase() : courseCode.trim().toUpperCase();
}

/**
 * Returns a consistent distinct color configuration for a given course based on its code prefix (CS, CC, HH, etc.).
 * Guarantees contrasting colors between distinct prefix groups.
 */
export function getCourseColorByPrefix(courseCode: string): string {
  const prefix = getCoursePrefix(courseCode);
  if (PREFIX_COLORS[prefix]) {
    return PREFIX_COLORS[prefix];
  }
  let hash = 0;
  for (let i = 0; i < prefix.length; i++) {
    hash = prefix.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % CONTRAST_COURSE_COLORS.length;
  return CONTRAST_COURSE_COLORS[index];
}

/**
 * Returns a distinct high-contrast color for an individual course code.
 */
export function getCourseColorByCode(courseCode: string): string {
  let hash = 0;
  for (let i = 0; i < courseCode.length; i++) {
    hash = courseCode.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % CONTRAST_COURSE_COLORS.length;
  return CONTRAST_COURSE_COLORS[index];
}

/**
 * Returns course color either grouped by prefix or individually per course with high contrast.
 * When courseIndex is provided in 'course' mode, it maps to zero-collision contrasting hues.
 */
export function getCourseColor(
  courseCode: string,
  mode: 'prefix' | 'course' = 'prefix',
  courseIndex?: number
): string {
  if (mode === 'course') {
    if (typeof courseIndex === 'number' && courseIndex >= 0) {
      return CONTRAST_COURSE_COLORS[courseIndex % CONTRAST_COURSE_COLORS.length];
    }
    return getCourseColorByCode(courseCode);
  }
  return getCourseColorByPrefix(courseCode);
}

/**
 * Computes a mapping of courseCode -> color for a given list of selected courses,
 * ensuring maximum contrast either by category (prefixes present in the selection) or individually.
 * When grouped by prefix, each unique prefix present in the selection is guaranteed a distinct,
 * high-contrast color compared to the other prefix groups present.
 */
export function getScheduleColorMap(
  courseCodes: string[],
  mode: 'prefix' | 'course' = 'prefix'
): Record<string, string> {
  const sortedCodes = [...courseCodes].sort();
  const colorMap: Record<string, string> = {};

  if (mode === 'course') {
    sortedCodes.forEach((code, idx) => {
      colorMap[code] = CONTRAST_COURSE_COLORS[idx % CONTRAST_COURSE_COLORS.length];
    });
  } else {
    // Collect unique prefixes present specifically in this selection
    const uniquePrefixes: string[] = [];
    sortedCodes.forEach(code => {
      const p = getCoursePrefix(code);
      if (!uniquePrefixes.includes(p)) {
        uniquePrefixes.push(p);
      }
    });

    sortedCodes.forEach(code => {
      const p = getCoursePrefix(code);
      const pIdx = uniquePrefixes.indexOf(p);
      colorMap[code] = CONTRAST_COURSE_COLORS[pIdx % CONTRAST_COURSE_COLORS.length];
    });
  }

  return colorMap;
}

export function getCourseGradient(courseCode: string, mode: 'prefix' | 'course' = 'prefix', courseIndex?: number): string {
  const color = getCourseColor(courseCode, mode, courseIndex);
  return `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`;
}

/**
 * Strips "UTEC-BA" prefix and cleans classroom location strings.
 */
export function formatLocation(loc?: string): string {
  if (!loc) return '';
  let clean = loc
    .replace(/UTEC[\s-]*/gi, '')
    .replace(/[\s-]*\bBA\b[\s-]*/gi, ' ')
    .replace(/^-+|-+$/g, '')
    .trim();
  return clean;
}

/**
 * Safely parses Spanish day strings (e.g. "Miércoles", "Sábado", "Lun", "Mié", "Sáb") into DayOfWeek enum.
 */
export function parseDayOfWeek(raw: string): DayOfWeek {
  if (!raw) return 'Lun';
  const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (clean.startsWith('mar')) return 'Mar';
  if (clean.startsWith('mie')) return 'Mie';
  if (clean.startsWith('jue')) return 'Jue';
  if (clean.startsWith('vie')) return 'Vie';
  if (clean.startsWith('sab')) return 'Sab';
  if (clean.startsWith('dom')) return 'Dom' as DayOfWeek;
  return 'Lun';
}

/**
 * Parses time string like "Mar. 15:00 - 17:00" or "Lun. 08:00 - 10:00"
 */
export function parseHorarioString(horarioStr: string): { day: DayOfWeek; startTime: string; endTime: string; startMinutes: number; endMinutes: number } | null {
  if (!horarioStr) return null;
  
  const match = horarioStr.trim().match(/(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo|Lun|Mar|Mié|Mie|Jue|Vie|Sáb|Sab|Dom)\.?\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/i);
  if (!match) return null;

  const day = parseDayOfWeek(match[1]);

  const startTime = match[2].padStart(5, '0');
  const endTime = match[3].padStart(5, '0');

  const startMinutes = timeToMinutes(startTime);
  const endMinutes = timeToMinutes(endTime);

  return { day, startTime, endTime, startMinutes, endMinutes };
}

export function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function sessionToBitmask(sessions: {day: string, startMinutes: number, endMinutes: number}[]): bigint {
  const dayOffsets: Record<string, bigint> = {
    'Lun': 0n, 'Mar': 60n, 'Mie': 120n, 'Jue': 180n, 'Vie': 240n, 'Sab': 300n, 'Dom': 360n
  };
  let mask = 0n;
  for (const s of sessions) {
    const dayOffset = dayOffsets[s.day];
    if (dayOffset === undefined) continue;
    
    // Each slot is 15 mins. 07:00 = 420.
    const startSlot = Math.max(0, Math.floor((s.startMinutes - 420) / 15));
    const endSlot = Math.max(0, Math.ceil((s.endMinutes - 420) / 15));
    
    for (let i = startSlot; i < endSlot; i++) {
       mask |= (1n << (dayOffset + BigInt(i)));
    }
  }
  return mask;
}

export function parseSessionType(groupStr: string): SessionType {
  const upper = groupStr.toUpperCase();
  if (upper.includes('TEORÍA') || upper.includes('TEORIA')) return 'Teoría';
  if (upper.includes('LABORATORIO') || upper.includes('LAB')) return 'Laboratorio';
  if (upper.includes('PRÁCTICA') || upper.includes('PRACTICA')) return 'Práctica';
  if (upper.includes('TALLER')) return 'Taller';
  return 'Otro';
}

/**
 * Detect conflicts between selected sections
 */
export function detectConflicts(courses: Course[], selectedSections: Record<string, string>): Conflict[] {
  const conflicts: Conflict[] = [];
  const activeSessions: { course: Course; sectionNumber: string; session: Session }[] = [];

  Object.entries(selectedSections).forEach(([courseCode, secNum]) => {
    const course = courses.find(c => c.code === courseCode);
    if (!course) return;
    const section = course.sections.find(s => s.sectionNumber === secNum);
    if (!section) return;

    section.sessions.forEach(sess => {
      activeSessions.push({ course, sectionNumber: secNum, session: sess });
    });
  });

  for (let i = 0; i < activeSessions.length; i++) {
    for (let j = i + 1; j < activeSessions.length; j++) {
      const item1 = activeSessions[i];
      const item2 = activeSessions[j];

      if (item1.course.code !== item2.course.code) {
        if (item1.session.day === item2.session.day) {
          const overlapStart = Math.max(item1.session.startMinutes, item2.session.startMinutes);
          const overlapEnd = Math.min(item1.session.endMinutes, item2.session.endMinutes);

          if (overlapStart < overlapEnd) {
            conflicts.push({
              id: `${item1.course.code}-${item1.session.id}_${item2.course.code}-${item2.session.id}`,
              course1Code: item1.course.code,
              course1Name: item1.course.name,
              section1Number: item1.sectionNumber,
              session1Group: item1.session.sessionGroup,
              course2Code: item2.course.code,
              course2Name: item2.course.name,
              section2Number: item2.sectionNumber,
              session2Group: item2.session.sessionGroup,
              day: item1.session.day,
              startTime: minutesToTime(overlapStart),
              endTime: minutesToTime(overlapEnd)
            });
          }
        }
      }
    }
  }

  return conflicts;
}

export function calculateTotalHours(courses: Course[], selectedSections: Record<string, string>): number {
  let totalMinutes = 0;
  Object.entries(selectedSections).forEach(([courseCode, secNum]) => {
    const course = courses.find(c => c.code === courseCode);
    if (!course) return;
    const section = course.sections.find(s => s.sectionNumber === secNum);
    if (!section) return;

    section.sessions.forEach(s => {
      totalMinutes += (s.endMinutes - s.startMinutes);
    });
  });
  return Math.round((totalMinutes / 60) * 10) / 10;
}

/**
 * Matches a main section number and optional subgroup label (e.g. "3", "Lab. 31") to the exact sectionNumber in a course's sections array (e.g. "3 (LABORATORIO 31)").
 */
export function matchSectionNumber(sections: Section[], mainSecNum: string, groupStr?: string): string {
  if (!sections || sections.length === 0) {
    return groupStr ? `${mainSecNum} (${groupStr})` : mainSecNum;
  }

  // 1. Exact match
  const targetLabel = groupStr ? `${mainSecNum} (${groupStr})` : mainSecNum;
  const exact = sections.find(s => s.sectionNumber === targetLabel);
  if (exact) return exact.sectionNumber;

  if (!groupStr || groupStr === '-' || groupStr === mainSecNum) {
    const mainOnly = sections.find(s => s.sectionNumber === mainSecNum || s.sectionNumber.split(' (')[0] === mainSecNum);
    if (mainOnly) return mainOnly.sectionNumber;
  }

  // 2. Fuzzy match on subgroup digits (e.g. "31" in "Lab. 31" matching "3 (LABORATORIO 31)")
  const cleanGroup = groupStr ? groupStr.replace(/^(?:Lab\.|Prac\.|Tall\.)\s*/i, '').trim() : '';
  const groupNumMatch = cleanGroup.match(/\d+/);
  const groupNum = groupNumMatch ? groupNumMatch[0] : cleanGroup;

  if (groupNum) {
    const fuzzy = sections.find(s => {
      const sMain = s.sectionNumber.split(' (')[0];
      if (sMain !== mainSecNum) return false;
      const sParen = s.sectionNumber.match(/\((.*?)\)/);
      if (!sParen) return false;
      const parenContent = sParen[1].toUpperCase();
      return parenContent.includes(groupNum) || (groupStr && parenContent.includes(groupStr.toUpperCase()));
    });
    if (fuzzy) return fuzzy.sectionNumber;
  }

  // 3. Fallback to main section number match
  const fallback = sections.find(s => s.sectionNumber.split(' (')[0] === mainSecNum);
  return fallback ? fallback.sectionNumber : targetLabel;
}

export interface ReminderOption {
  value: number; // minutes before class (0 = no reminder)
  label: string;
}

export const REMINDER_OPTIONS: ReminderOption[] = [
  { value: 0, label: 'Sin recordatorio' },
  { value: 5, label: '5 minutos antes' },
  { value: 10, label: '10 minutos antes' },
  { value: 15, label: '15 minutos antes (Recomendado)' },
  { value: 30, label: '30 minutos antes' },
  { value: 45, label: '45 minutos antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 día antes' },
];

export function getCombinations<T>(array: T[], k: number): T[][] {
  const results: T[][] = [];
  
  function helper(start: number, current: T[]) {
    if (current.length === k) {
      results.push([...current]);
      return;
    }
    for (let i = start; i < array.length; i++) {
      current.push(array[i]);
      helper(i + 1, current);
      current.pop();
    }
  }
  
  helper(0, []);
  return results;
}

export interface CourseDepartmentPalette {
  codeBg: string;
  codeText: string;
  secBg: string;
  secText: string;
  borderAccent: string;
}

const COMPUTING_DATA_PREFIXES = new Set(['CS', 'DS', 'SI', 'CB', 'CD', 'IS', 'CY']);
const ENGINEERING_PREFIXES = new Set(['EL', 'ME', 'MT', 'CI', 'CV', 'IN', 'EN', 'IQ', 'AM', 'BI', 'QI']);
const SCIENCES_MATH_PREFIXES = new Set(['MA', 'CC', 'FI', 'QU', 'EG']);

/**
 * Returns deterministic faculty-colored bicolor palette tokens for a course code
 * under the Polychrome Grafton Swiss Architectural system.
 */
export function getCourseDepartmentPalette(courseCode: string): CourseDepartmentPalette {
  const prefix = (courseCode || '').trim().toUpperCase().match(/^[A-Z]+/)?.[0] || '';

  if (COMPUTING_DATA_PREFIXES.has(prefix)) {
    return {
      codeBg: '#005A8C',
      codeText: '#FFFFFF',
      secBg: '#F0F6FA',
      secText: '#0A2E46',
      borderAccent: '#005A8C',
    };
  }

  if (ENGINEERING_PREFIXES.has(prefix)) {
    return {
      codeBg: '#B8332A',
      codeText: '#FFFFFF',
      secBg: '#FDF2F1',
      secText: '#4A120E',
      borderAccent: '#B8332A',
    };
  }

  if (SCIENCES_MATH_PREFIXES.has(prefix)) {
    return {
      codeBg: '#B86200',
      codeText: '#FFFFFF',
      secBg: '#FDF6EC',
      secText: '#4D2600',
      borderAccent: '#B86200',
    };
  }

  // Business, Management & Humanities (AD, BA, HH, GH, PI, PR, GI) and fallback
  return {
    codeBg: '#3D348B',
    codeText: '#FFFFFF',
    secBg: '#F3F2FA',
    secText: '#1E194D',
    borderAccent: '#3D348B',
  };
}

export interface FacultyPolychrome {
  accent: string;
  bg: string;
  text: string;
}

/**
 * Returns Polychrome Swiss Architectural faculty colors (Computing Cobalt, Engineering Terracotta,
 * Basic Sciences Ochre, or Business/Humanities Indigo) from either a course code or department label.
 */
export function getFacultyPolychrome(codeOrDept: string): FacultyPolychrome {
  const raw = (codeOrDept || '').trim();
  if (/^[A-Za-z]{2,4}\d{3,4}/.test(raw)) {
    const pal = getCourseDepartmentPalette(raw);
    return { accent: pal.codeBg, bg: pal.secBg, text: pal.secText };
  }

  const upper = raw.toUpperCase();
  if (
    COMPUTING_DATA_PREFIXES.has(upper) ||
    /COMPUTACI[ÓO]N|\bDATOS\b|\bDATA\b|SOFTWARE|\bSISTEMAS\b|INTELIGENCIA ARTIFICIAL/.test(upper)
  ) {
    return { accent: '#005A8C', bg: '#F0F6FA', text: '#0A2E46' };
  }
  if (
    ENGINEERING_PREFIXES.has(upper) ||
    /INGENIER|MEC[AÁ]NIC|MEC[AÁ]TR|\bCIVIL\b|ELECTR|INDUSTRIAL|AMBIENTAL|\bENERG|\bBIO|QU[IÍ]MIC/.test(upper)
  ) {
    return { accent: '#B8332A', bg: '#FDF2F1', text: '#4A120E' };
  }
  if (
    SCIENCES_MATH_PREFIXES.has(upper) ||
    /\bCIENCIAS\b|B[AÁ]SICAS|MATEM|F[IÍ]SICA|ESTAD[IÍ]STIC/.test(upper)
  ) {
    return { accent: '#B86200', bg: '#FDF6EC', text: '#4D2600' };
  }
  return { accent: '#3D348B', bg: '#F3F2FA', text: '#1E194D' };
}
