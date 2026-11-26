import type { Course, DayOfWeek, SessionType } from '../types/schedule';
import type {
  ProfessorInfo,
  ProfessorSession,
  ProfessorCourseSummary,
  ProfessorFilterState
} from '../types/professor';
import type { ClassroomInfo } from '../types/classroom';
import { parseLocationInfo, ALL_DAYS } from './classroomUtils';
import { parseSessionType, getCourseColor, normalizeString } from './scheduleUtils';

export const DEPARTMENT_CONFIG: Record<string, { label: string; color: string }> = {
  CS: { label: 'Ciencia de la Computación', color: '#3b82f6' },
  CC: { label: 'Ciencias', color: '#6366f1' },
  DS: { label: 'Ciencia de Datos', color: '#8b5cf6' },
  IN: { label: 'Ingeniería Industrial', color: '#059669' },
  ME: { label: 'Mecatrónica / Mecánica', color: '#06b6d4' },
  BI: { label: 'Bioingeniería', color: '#10b981' },
  HH: { label: 'Humanidades y Artes', color: '#ec4899' },
  PI: { label: 'Proyectos Interdisciplinarios', color: '#f59e0b' },
  MA: { label: 'Matemáticas', color: '#3b82f6' },
  QU: { label: 'Química', color: '#14b8a6' },
  FIS: { label: 'Física', color: '#8b5cf6' },
  AM: { label: 'Ing. Ambiental', color: '#22c55e' },
  ET: { label: 'Ing. Electrónica', color: '#eab308' },
  AD: { label: 'Administración y Negocios', color: '#f97316' },
  EN: { label: 'Ing. de la Energía', color: '#ef4444' },
  OTRO: { label: 'Otras Áreas', color: '#64748b' }
};

/**
 * Returns department identifier and metadata from course code
 */
export function getDepartmentFromCourseCode(courseCode: string): { code: string; label: string; color: string } {
  if (!courseCode) return { code: 'OTRO', ...DEPARTMENT_CONFIG.OTRO };

  const prefixMatch = courseCode.match(/^([A-Za-z]+)/);
  if (!prefixMatch) return { code: 'OTRO', ...DEPARTMENT_CONFIG.OTRO };

  const prefix = prefixMatch[1].toUpperCase();
  if (DEPARTMENT_CONFIG[prefix]) {
    return { code: prefix, ...DEPARTMENT_CONFIG[prefix] };
  }

  // Check 2-letter fallback if prefix is 3+ letters (e.g. FIS -> FIS, COM -> CS)
  const twoLetter = prefix.slice(0, 2);
  if (DEPARTMENT_CONFIG[twoLetter]) {
    return { code: twoLetter, ...DEPARTMENT_CONFIG[twoLetter] };
  }

  return { code: 'OTRO', ...DEPARTMENT_CONFIG.OTRO };
}

/**
 * Cleanly formats and normalizes academic professor names
 */
export function formatProfessorName(raw: string): {
  displayName: string;
  lastNameFirst: string;
  initials: string;
} {
  if (!raw) return { displayName: 'Docente Sin Nombre', lastNameFirst: 'Docente', initials: 'D' };

  const cleaned = raw.replace(/\s+/g, ' ').trim();

  // Helper to capitalize words while handling small connectors (de, del, la, van, etc.)
  const toTitleCase = (str: string) => {
    const minorWords = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'di', 'van', 'von']);
    return str
      .toLowerCase()
      .split(' ')
      .map((word, idx) => {
        if (idx > 0 && minorWords.has(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  };

  if (cleaned.includes(',')) {
    const [rawLast, rawFirst] = cleaned.split(',').map(s => s.trim());
    const displayFirst = toTitleCase(rawFirst || '');
    const displayLast = toTitleCase(rawLast || '');
    const displayName = (displayFirst + ' ' + displayLast).trim();
    const lastNameFirst = (displayLast + ', ' + displayFirst).trim();

    // Initials: First letter of first name + First letter of last name
    const firstInitial = (rawFirst || '').trim().charAt(0).toUpperCase();
    const lastInitial = (rawLast || '').trim().charAt(0).toUpperCase();
    const initials = (firstInitial + lastInitial) || 'P';

    return { displayName, lastNameFirst, initials };
  } else {
    const parts = cleaned.split(' ').filter(Boolean);
    const displayName = toTitleCase(cleaned);
    let initials = 'P';
    if (parts.length >= 2) {
      initials = (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    } else if (parts.length === 1) {
      initials = parts[0].slice(0, 2).toUpperCase();
    }
    return {
      displayName,
      lastNameFirst: displayName,
      initials
    };
  }
}

/**
 * Extracts and compiles comprehensive Professor directory from raw parsed Courses array
 */
export function extractProfessorsFromCourses(courses: Course[]): ProfessorInfo[] {
  interface ProfAccumulator {
    rawName: string;
    email: string;
    sessionKeys: Set<string>;
    sessions: ProfessorSession[];
    courseCodes: Set<string>;
    rooms: Set<string>;
  }

  const profMap = new Map<string, ProfAccumulator>();

  for (const course of courses) {
    const courseColor = course.color || getCourseColor(course.code);

    for (const section of course.sections) {
      for (const session of section.sessions) {
        const rawProf = (session.professor || '').trim();
        if (!rawProf || rawProf.toLowerCase() === 'docente' || rawProf === '-') continue;

        const profKey = rawProf.toLowerCase();
        if (!profMap.has(profKey)) {
          profMap.set(profKey, {
            rawName: rawProf,
            email: session.email || '',
            sessionKeys: new Set(),
            sessions: [],
            courseCodes: new Set(),
            rooms: new Set()
          });
        }

        const profAcc = profMap.get(profKey)!;
        if (!profAcc.email && session.email) {
          profAcc.email = session.email;
        }

        const mainSecNum = section.sectionNumber.split(' (')[0].trim();

        // Deduplication key to prevent repeated sessions from student sub-group variants
        // In UTEC's master schedule, multi-subgroup variants share the same Theory session.
        // We deduplicate by courseCode, mainSecNum, sessionGroup, day, and time range.
        const dedupeKey = `${course.code}-${mainSecNum}-${session.sessionGroup}-${session.day}-${session.startMinutes}-${session.endMinutes}`;
        if (profAcc.sessionKeys.has(dedupeKey)) continue;
        profAcc.sessionKeys.add(dedupeKey);

        const durationHours = Math.max(0.5, (session.endMinutes - session.startMinutes) / 60);
        const parsedLoc = parseLocationInfo(session.location);
        const roomCode = parsedLoc ? parsedLoc.code : (session.location || 'Virtual');
        const roomDisplayName = parsedLoc ? parsedLoc.displayName : (session.location || 'Aula Asignada');
        const floor = parsedLoc ? parsedLoc.floor : 1;

        // Check if there is already an existing session for the same professor, course, section, day, time range, and room.
        // (E.g. when multiple lab sub-groups like Lab 11 and Lab 12 are taught by the same professor in the same room simultaneously)
        const sameSlotSession = profAcc.sessions.find(
          s =>
            s.courseCode === course.code &&
            s.sectionNumber === mainSecNum &&
            s.day === session.day &&
            s.startMinutes === session.startMinutes &&
            s.endMinutes === session.endMinutes &&
            s.roomCode === roomCode
        );

        if (sameSlotSession) {
          // Merge with existing session: unify sessionGroup name e.g. "LABORATORIO 11 / 12"
          const curGroup = sameSlotSession.sessionGroup;
          const newGroup = session.sessionGroup;
          if (!curGroup.includes(newGroup)) {
            const numMatch = newGroup.match(/\d+$/);
            if (numMatch && curGroup.includes(parseSessionType(newGroup).toUpperCase())) {
              sameSlotSession.sessionGroup = `${curGroup} / ${numMatch[0]}`;
            } else {
              sameSlotSession.sessionGroup = `${curGroup} / ${newGroup}`;
            }
          }
          sameSlotSession.vacancies += (session.vacancies || 0);
          sameSlotSession.enrolled += (session.enrolled || 0);
          continue;
        }

        profAcc.courseCodes.add(course.code);
        if (roomCode && roomCode !== 'Virtual') profAcc.rooms.add(roomCode);

        profAcc.sessions.push({
          id: `${course.code}-${mainSecNum}-${session.sessionGroup}-${session.day}-${session.startMinutes}`,
          courseCode: course.code,
          courseName: course.name,
          courseColor,
          sectionNumber: mainSecNum,
          sessionGroup: session.sessionGroup,
          sessionType: parseSessionType(session.sessionGroup),
          day: session.day,
          startTime: session.startTime,
          endTime: session.endTime,
          startMinutes: session.startMinutes,
          endMinutes: session.endMinutes,
          durationHours,
          frequency: session.frequency || 'Semana General',
          rawLocation: session.location,
          roomCode,
          roomDisplayName,
          floor,
          modality: session.modality || 'Presencial',
          vacancies: session.vacancies || 0,
          enrolled: session.enrolled || 0
        });
      }
    }
  }

  // Compile final ProfessorInfo list
  const professors: ProfessorInfo[] = [];

  profMap.forEach((acc, key) => {
    const { displayName, lastNameFirst, initials } = formatProfessorName(acc.rawName);

    // Group sessions by day & sort chronologically
    const sessionsByDay: Record<DayOfWeek, ProfessorSession[]> = {
      Lun: [],
      Mar: [],
      Mie: [],
      Jue: [],
      Vie: [],
      Sab: []
    };

    let totalHours = 0;
    let totalVacancies = 0;
    let totalEnrolled = 0;
    let earliestStart = 1440;
    let latestEnd = 0;

    const dayHoursMap: Partial<Record<DayOfWeek, number>> = {};

    acc.sessions.forEach(sess => {
      if (sessionsByDay[sess.day]) {
        sessionsByDay[sess.day].push(sess);
        totalHours += sess.durationHours;
        totalVacancies += sess.vacancies;
        totalEnrolled += sess.enrolled;

        earliestStart = Math.min(earliestStart, sess.startMinutes);
        latestEnd = Math.max(latestEnd, sess.endMinutes);

        dayHoursMap[sess.day] = (dayHoursMap[sess.day] || 0) + sess.durationHours;
      }
    });

    ALL_DAYS.forEach(day => {
      sessionsByDay[day].sort((a, b) => a.startMinutes - b.startMinutes);
    });

    // Determine busiest day
    let busiestDay: DayOfWeek | null = null;
    let maxDayHours = 0;
    ALL_DAYS.forEach(day => {
      const h = dayHoursMap[day] || 0;
      if (h > maxDayHours) {
        maxDayHours = h;
        busiestDay = day;
      }
    });

    const daysTaught = ALL_DAYS.filter(d => sessionsByDay[d].length > 0);

    // Compile courses summaries
    const courseMap = new Map<string, ProfessorCourseSummary>();
    acc.sessions.forEach(sess => {
      if (!courseMap.has(sess.courseCode)) {
        courseMap.set(sess.courseCode, {
          code: sess.courseCode,
          name: sess.courseName,
          color: sess.courseColor,
          sectionsCount: 0,
          sections: [],
          sectionGroups: [],
          totalWeeklyHours: 0,
          roomCodes: []
        });
      }
      const cSummary = courseMap.get(sess.courseCode)!;
      cSummary.totalWeeklyHours += sess.durationHours;
      if (!cSummary.sections.includes(sess.sectionNumber)) {
        cSummary.sections.push(sess.sectionNumber);
        cSummary.sectionsCount++;
      }
      if (sess.roomCode && sess.roomCode !== 'Virtual' && !cSummary.roomCodes.includes(sess.roomCode)) {
        cSummary.roomCodes.push(sess.roomCode);
      }
    });

    // Build structured section groups for each course
    courseMap.forEach(cSummary => {
      cSummary.sections.sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
      );

      cSummary.sectionGroups = cSummary.sections.map(secNum => {
        const secSessions = acc.sessions.filter(
          s => s.courseCode === cSummary.code && s.sectionNumber === secNum
        );
        secSessions.sort((a, b) => {
          const dayOrder = ALL_DAYS.indexOf(a.day) - ALL_DAYS.indexOf(b.day);
          if (dayOrder !== 0) return dayOrder;
          return a.startMinutes - b.startMinutes;
        });

        const vacancies = Math.max(...secSessions.map(s => s.vacancies), 0);
        const enrolled = Math.max(...secSessions.map(s => s.enrolled), 0);
        const secHours = secSessions.reduce((sum, s) => sum + s.durationHours, 0);
        const modalities = Array.from(new Set(secSessions.map(s => s.modality))).filter(Boolean);
        const roomCodes = Array.from(new Set(secSessions.map(s => s.roomCode))).filter(r => r && r !== 'Virtual');

        return {
          sectionNumber: secNum,
          sessions: secSessions,
          vacancies,
          enrolled,
          totalWeeklyHours: Math.round(secHours * 10) / 10,
          modalities: modalities.length > 0 ? modalities : ['Presencial'],
          roomCodes
        };
      });

      cSummary.totalWeeklyHours = Math.round(cSummary.totalWeeklyHours * 10) / 10;
    });

    const coursesSummaryList = Array.from(courseMap.values()).sort((a, b) => b.totalWeeklyHours - a.totalWeeklyHours);

    // Department inference from primary course
    const primaryCourseCode = coursesSummaryList[0]?.code || '';
    const deptInfo = getDepartmentFromCourseCode(primaryCourseCode);

    const uniqueSectionsCount = new Set(acc.sessions.map(s => `${s.courseCode}-${s.sectionNumber}`)).size;

    professors.push({
      id: key.replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-'),
      rawName: acc.rawName,
      displayName,
      lastNameFirst,
      initials,
      email: acc.email,
      department: deptInfo.code,
      departmentLabel: deptInfo.label,
      sessions: acc.sessions,
      sessionsByDay,
      courses: coursesSummaryList,
      totalHoursPerWeek: Math.round(totalHours * 10) / 10,
      totalSessionsCount: acc.sessions.length,
      uniqueCoursesCount: coursesSummaryList.length,
      uniqueSectionsCount,
      uniqueRooms: Array.from(acc.rooms).sort(),
      daysTaught,
      busiestDay,
      totalVacancies,
      totalEnrolled,
      earliestStartMinutes: earliestStart === 1440 ? 420 : earliestStart,
      latestEndMinutes: latestEnd === 0 ? 1320 : latestEnd
    });
  });

  // Sort alphabetically by displayName ascending by default
  professors.sort((a, b) => a.displayName.localeCompare(b.displayName));

  return professors;
}

/**
 * Real-time live status evaluation for a professor
 */
export function evaluateProfessorLiveStatus(
  prof: ProfessorInfo,
  nowDay: DayOfWeek,
  nowMinutes: number
): {
  isTeachingNow: boolean;
  currentSession?: ProfessorSession;
  nextSession?: ProfessorSession;
  minutesUntilNext?: number;
} {
  const todaySessions = prof.sessionsByDay[nowDay] || [];

  // Check if currently teaching
  const currentSession = todaySessions.find(
    s => nowMinutes >= s.startMinutes && nowMinutes < s.endMinutes
  );

  if (currentSession) {
    return {
      isTeachingNow: true,
      currentSession
    };
  }

  // Look for next class today
  const nextToday = todaySessions.find(s => s.startMinutes > nowMinutes);
  if (nextToday) {
    return {
      isTeachingNow: false,
      nextSession: nextToday,
      minutesUntilNext: nextToday.startMinutes - nowMinutes
    };
  }

  // Otherwise find next class in upcoming days
  const currentDayIndex = ALL_DAYS.indexOf(nowDay);
  for (let offset = 1; offset < ALL_DAYS.length; offset++) {
    const nextDay = ALL_DAYS[(currentDayIndex + offset) % ALL_DAYS.length];
    const sessions = prof.sessionsByDay[nextDay] || [];
    if (sessions.length > 0) {
      return {
        isTeachingNow: false,
        nextSession: sessions[0]
      };
    }
  }

  return { isTeachingNow: false };
}

/**
 * Filter and sort professors according to search query, day, department and live flags
 */
export function filterAndSortProfessors(
  professors: ProfessorInfo[],
  filter: ProfessorFilterState,
  nowDay: DayOfWeek,
  nowMinutes: number
): ProfessorInfo[] {
  const normQuery = normalizeString(filter.searchQuery);

  return professors
    .filter(prof => {
      // 1. Text search across name, academic name, email, course codes, course names, rooms
      if (normQuery) {
        const matchesName =
          normalizeString(prof.displayName).includes(normQuery) ||
          normalizeString(prof.lastNameFirst).includes(normQuery) ||
          normalizeString(prof.rawName).includes(normQuery);

        const matchesEmail = normalizeString(prof.email).includes(normQuery);

        const matchesCourse = prof.courses.some(
          c => normalizeString(c.code).includes(normQuery) || normalizeString(c.name).includes(normQuery)
        );

        const matchesRoom = prof.uniqueRooms.some(r => normalizeString(r).includes(normQuery));

        if (!matchesName && !matchesEmail && !matchesCourse && !matchesRoom) {
          return false;
        }
      }

      // 2. Day filter
      if (filter.selectedDay !== 'ALL') {
        if (!prof.daysTaught.includes(filter.selectedDay)) {
          return false;
        }
      }

      // 3. Department filter
      if (filter.selectedDepartment !== 'ALL') {
        if (prof.department !== filter.selectedDepartment) {
          return false;
        }
      }

      // 4. Modality filter
      if (filter.selectedModality !== 'ALL') {
        const hasModality = prof.sessions.some(s =>
          filter.selectedModality === 'Presencial'
            ? s.modality.toLowerCase().includes('presencial')
            : !s.modality.toLowerCase().includes('presencial')
        );
        if (!hasModality) return false;
      }

      // 5. Live now filter
      if (filter.onlyLiveNow) {
        const { isTeachingNow } = evaluateProfessorLiveStatus(prof, nowDay, nowMinutes);
        if (!isTeachingNow) return false;
      }

      // 6. Only today filter
      if (filter.onlyToday) {
        if (!prof.daysTaught.includes(nowDay)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      switch (filter.sortBy) {
        case 'name_desc':
          return b.displayName.localeCompare(a.displayName);
        case 'hours_desc':
          return b.totalHoursPerWeek - a.totalHoursPerWeek || a.displayName.localeCompare(b.displayName);
        case 'courses_desc':
          return b.uniqueCoursesCount - a.uniqueCoursesCount || a.displayName.localeCompare(b.displayName);
        case 'sessions_desc':
          return b.totalSessionsCount - a.totalSessionsCount || a.displayName.localeCompare(b.displayName);
        case 'students_desc':
          return b.totalEnrolled - a.totalEnrolled || b.totalVacancies - a.totalVacancies;
        case 'name_asc':
        default:
          return a.displayName.localeCompare(b.displayName);
      }
    });
}

/**
 * Cross-references parsed Excel courses with scraped intranet sessions to fill in
 * missing or unassigned professors ("DOCENTE UTEC" or blank) with their real assigned teachers.
 */
export function enrichCoursesWithIntranetData(courses: Course[], intranetClassrooms: ClassroomInfo[]): Course[] {
  // Index intranet sessions by courseCode + sectionNumber + day
  const intranetMap = new Map<string, { professor: string; email: string }>();

  for (const room of intranetClassrooms) {
    for (const day of ALL_DAYS) {
      const daySessions = room.sessionsByDay[day] || [];
      for (const sess of daySessions) {
        if (sess.courseCode === 'RESERVA' || sess.courseCode === 'ACTIVIDAD') continue;
        if (!sess.professor || /docente\s*utec/i.test(sess.professor)) continue;

        const secNorm = String(parseInt(sess.sectionNumber, 10) || sess.sectionNumber).trim();
        const key = `${sess.courseCode.toUpperCase()}::${secNorm}::${day}`;
        if (!intranetMap.has(key)) {
          intranetMap.set(key, {
            professor: sess.professor,
            email: sess.email || ''
          });
        }
      }
    }
  }

  // Clone and enrich courses
  return courses.map(course => ({
    ...course,
    sections: course.sections.map(section => {
      const secNorm = String(parseInt(section.sectionNumber, 10) || section.sectionNumber).trim();
      return {
        ...section,
        sessions: section.sessions.map(session => {
          const p = (session.professor || '').trim();
          const isMissing = !p || /docente\s*utec/i.test(p) || /por\s*asignar/i.test(p) || /no\s*asignado/i.test(p);
          if (isMissing && session.day) {
            const key = `${course.code.toUpperCase()}::${secNorm}::${session.day}`;
            if (intranetMap.has(key)) {
              const found = intranetMap.get(key)!;
              return {
                ...session,
                professor: found.professor,
                email: found.email || session.email
              };
            }
          }
          return session;
        })
      };
    })
  }));
}

/**
 * Standardizes academic session group strings to canonical abbreviations:
 * e.g. "TEORÍA 11" -> "TEO 11", "LABORATORIO 14" -> "LAB 14", "PRÁCTICA 2" -> "PRÁC 2".
 */
export function abbreviateSessionGroup(group: string): string {
  if (!group) return '';
  return group
    .replace(/\bLABORATORIO\b/gi, 'LAB')
    .replace(/\bTEOR[ÍI]A\b/gi, 'TEO')
    .replace(/\bPR[ÁA]CTICA\b/gi, 'PRÁC')
    .replace(/\bTALLER\b/gi, 'TAL')
    .replace(/\bSEMINARIO\b/gi, 'SEM')
    .trim();
}

/**
 * Normalizes text for deterministic canonical professor matching:
 * decomposes diacritics, lowercase, trims spaces.
 */
export function normalizeText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits normalized text into whole alphanumeric words.
 */
export function getWords(str: string): string[] {
  return normalizeText(str)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * 4-Tier Deterministic Canonical Professor Resolver:
 * NEVER matches substrings inside longer words (e.g. prevents "espinoza" matching "pino").
 */
export function resolveCanonicalProfessor<
  T extends {
    rawName?: string;
    name?: string;
    nombre?: string;
    displayName?: string;
    lastNameFirst?: string;
    email?: string;
    id?: string;
  }
>(query: string, professors: T[]): T | undefined {
  if (!query || !professors?.length) return undefined;
  const decoded = decodeURIComponent(query).trim();
  const qNorm = normalizeText(decoded);
  const qNoComma = qNorm.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();

  // If query is "Lastnames, Firstnames" (e.g. "Pino Matos, Jose"), also build "jose pino matos"
  let qReordered = qNoComma;
  if (decoded.includes(',')) {
    const [last, first] = decoded.split(',').map((s) => normalizeText(s));
    if (first && last) qReordered = `${first} ${last}`.replace(/\s+/g, ' ').trim();
  }

  const getProfStrings = (p: T) => {
    const raw = p.rawName || p.nombre || p.name || p.displayName || '';
    const normRaw = normalizeText(raw);
    const normNoComma = normRaw.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    let reordered = normNoComma;
    if (raw.includes(',')) {
      const [l, f] = raw.split(',').map((s) => normalizeText(s));
      if (f && l) reordered = `${f} ${l}`.replace(/\s+/g, ' ').trim();
    }
    const dName = normalizeText(p.displayName || '');
    const lName = normalizeText(p.lastNameFirst || '');
    const id = normalizeText(p.id || '');
    const emailUser = normalizeText((p.email || '').split('@')[0]);
    // Collect all unique words across all name variations
    const allWords = Array.from(
      new Set([
        ...getWords(raw),
        ...getWords(p.displayName || ''),
        ...getWords(p.lastNameFirst || '')
      ])
    );
    return { normRaw, normNoComma, reordered, dName, lName, id, emailUser, words: allWords };
  };

  // TIER 1: Exact match on raw name, comma-stripped name, reordered "First Last" name, displayName, lastNameFirst, id or email prefix
  const tier1 = professors.find((p) => {
    const s = getProfStrings(p);
    return (
      s.normRaw === qNorm ||
      s.normNoComma === qNoComma ||
      s.reordered === qNoComma ||
      s.normNoComma === qReordered ||
      s.reordered === qReordered ||
      s.dName === qNorm ||
      s.dName === qNoComma ||
      s.dName === qReordered ||
      s.lName === qNorm ||
      s.lName === qNoComma ||
      s.id === qNorm ||
      (s.emailUser && s.emailUser === qNorm)
    );
  });
  if (tier1) return tier1;

  // TIER 2: Exact whole-word set equality (same exact words, zero extra words)
  const qWords = getWords(decoded);
  const tier2 = professors.find((p) => {
    const pWords = getProfStrings(p).words;
    return pWords.length === qWords.length && qWords.every((qw) => pWords.includes(qw));
  });
  if (tier2) return tier2;

  // TIER 3: All query words match as COMPLETE WHOLE WORDS (never substring "pino" inside "espinoza"!)
  // Sort by smallest word-count difference so "Pino Matos, Jose" (3 words) beats any 4-word name
  const tier3Candidates = professors
    .map((p) => ({ prof: p, words: getProfStrings(p).words }))
    .filter(({ words }) => qWords.every((qw) => words.includes(qw)))
    .sort((a, b) => a.words.length - b.words.length);

  if (tier3Candidates.length > 0) return tier3Candidates[0].prof;

  // TIER 4: Whole-word prefix match only if Tier 1-3 found nothing
  const tier4Candidates = professors
    .map((p) => ({ prof: p, words: getProfStrings(p).words }))
    .filter(({ words }) => qWords.every((qw) => words.some((pw) => pw.startsWith(qw))))
    .sort((a, b) => a.words.length - b.words.length);

  return tier4Candidates[0]?.prof;
}
