// 本地持久化状态管理（localStorage + JSON 导入导出 + 平滑兼容旧版数据迁移）
window.StudyStore = (function () {
  const STORAGE_KEY = 'dualcert_studio_state_v2';
  const LEGACY_KEY = 'dualcert_studio_state_v1';

  function getTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function createDefaultState() {
    return {
      version: 2,
      theme: 'light',
      activeExamFilter: 'both', // 'both' | 'gaoxiang' | 'ncpAai'
      schedules: {
        gaoxiang: JSON.parse(JSON.stringify(window.EXAM_CONFIG.gaoxiang.defaultSchedule)),
        ncpAai: JSON.parse(JSON.stringify(window.EXAM_CONFIG.ncpAai.defaultSchedule))
      },
      selectedDay: {
        gaoxiang: null,
        ncpAai: null
      },
      progress: {},
      dailyLogs: {},
      timePrefs: {
        useCustomDefault: false,
        weekdayDefault: 75,
        weekendDefault: 120,
        dailyOverrides: {}
      },
      notificationsEnabled: false
    };
  }

  function migrateFromLegacy(legacy) {
    const def = createDefaultState();
    const migratedProgress = {};
    // 保留用户的 NCP-AAI 学习记录与偏好设置，软考全新切换到高项第4版 55 天计划
    Object.entries(legacy.progress || {}).forEach(([k, v]) => {
      if (k.startsWith('ncpAai:')) migratedProgress[k] = v;
    });
    const migratedLogs = {};
    Object.entries(legacy.dailyLogs || {}).forEach(([dateStr, log]) => {
      if (log && Array.isArray(log.ncpAai) && log.ncpAai.length > 0) {
        migratedLogs[dateStr] = { gaoxiang: [], ncpAai: log.ncpAai, minutes: log.minutes || 0 };
      }
    });
    return {
      ...def,
      theme: legacy.theme || def.theme,
      activeExamFilter: legacy.activeExamFilter === 'zhongxiang' ? 'gaoxiang' : (legacy.activeExamFilter || 'both'),
      schedules: {
        gaoxiang: def.schedules.gaoxiang,
        ncpAai: {
          ...def.schedules.ncpAai,
          ...(legacy.schedules?.ncpAai || {}),
          checklist: {
            ...def.schedules.ncpAai.checklist,
            ...(legacy.schedules?.ncpAai?.checklist || {})
          }
        }
      },
      selectedDay: {
        gaoxiang: null,
        ncpAai: legacy.selectedDay?.ncpAai || null
      },
      progress: migratedProgress,
      dailyLogs: migratedLogs,
      timePrefs: {
        ...def.timePrefs,
        ...(legacy.timePrefs || {}),
        dailyOverrides: { ...(legacy.timePrefs?.dailyOverrides || {}) }
      },
      notificationsEnabled: Boolean(legacy.notificationsEnabled)
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const legacyRaw = localStorage.getItem(LEGACY_KEY);
        if (legacyRaw) {
          const migrated = migrateFromLegacy(JSON.parse(legacyRaw));
          localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
          return migrated;
        }
        return createDefaultState();
      }
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return {
        ...def,
        ...parsed,
        schedules: {
          gaoxiang: {
            ...def.schedules.gaoxiang,
            ...(parsed.schedules?.gaoxiang || {}),
            checklist: {
              ...def.schedules.gaoxiang.checklist,
              ...(parsed.schedules?.gaoxiang?.checklist || {})
            }
          },
          ncpAai: {
            ...def.schedules.ncpAai,
            ...(parsed.schedules?.ncpAai || {}),
            checklist: {
              ...def.schedules.ncpAai.checklist,
              ...(parsed.schedules?.ncpAai?.checklist || {})
            }
          }
        },
        selectedDay: {
          ...def.selectedDay,
          ...(parsed.selectedDay || {})
        },
        progress: parsed.progress || {},
        dailyLogs: parsed.dailyLogs || {},
        timePrefs: {
          ...def.timePrefs,
          ...(parsed.timePrefs || {}),
          dailyOverrides: {
            ...(parsed.timePrefs?.dailyOverrides || {})
          }
        }
      };
    } catch (e) {
      console.error('Failed to load state:', e);
      return createDefaultState();
    }
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save state:', e);
    }
  }

  function getPlan(examId) {
    return examId === 'gaoxiang' ? window.GAOXIANG_PLAN : window.NCP_AAI_PLAN;
  }

  function getRecordKey(examId, day) {
    return `${examId}:${day}`;
  }

  function getRecord(examId, day) {
    const key = getRecordKey(examId, day);
    const planItem = getPlan(examId).find((item) => item.day === day);
    const stepCount = planItem ? planItem.how.length : 3;
    const existing = state.progress[key];
    if (existing) {
      return {
        checkedIn: Boolean(existing.checkedIn),
        checkedInDate: existing.checkedInDate || null,
        checkedInAt: existing.checkedInAt || null,
        mastery: existing.mastery || 'good',
        note: existing.note || '',
        stepsDone: Array.isArray(existing.stepsDone)
          ? existing.stepsDone
          : new Array(stepCount).fill(false),
        studyMinutes: Number(existing.studyMinutes || 0),
        autoFilledMinutes: Boolean(existing.autoFilledMinutes)
      };
    }
    return {
      checkedIn: false,
      checkedInDate: null,
      checkedInAt: null,
      mastery: 'good',
      note: '',
      stepsDone: new Array(stepCount).fill(false),
      studyMinutes: 0,
      autoFilledMinutes: false
    };
  }

  function updateRecord(examId, day, patch) {
    const key = getRecordKey(examId, day);
    const current = getRecord(examId, day);
    state.progress[key] = { ...current, ...patch };
    save();
    return state.progress[key];
  }

  function getActiveDay(examId) {
    const plan = getPlan(examId);
    const manual = state.selectedDay[examId];
    if (manual && manual >= 1 && manual <= plan.length) {
      return manual;
    }

    const today = getTodayStr();
    let latestCheckedToday = null;
    for (const item of plan) {
      const rec = state.progress[getRecordKey(examId, item.day)];
      if (rec && rec.checkedIn && rec.checkedInDate === today) {
        latestCheckedToday = item.day;
      }
    }
    if (latestCheckedToday !== null) return latestCheckedToday;

    for (const item of plan) {
      const rec = state.progress[getRecordKey(examId, item.day)];
      if (!rec || !rec.checkedIn) return item.day;
    }
    return plan.length;
  }

  function setSelectedDay(examId, day) {
    const plan = getPlan(examId);
    const clamped = Math.max(1, Math.min(plan.length, day));
    state.selectedDay[examId] = clamped;
    save();
  }

  function toggleCheckIn(examId, day, extra = {}) {
    const today = getTodayStr();
    const rec = getRecord(examId, day);
    const nextChecked = !rec.checkedIn;
    const planItem = getPlan(examId).find((p) => p.day === day);

    const nextSteps = nextChecked
      ? rec.stepsDone.map(() => true)
      : rec.stepsDone;

    const autoFilled = nextChecked && rec.studyMinutes === 0 && !extra.studyMinutes;
    const defaultFill = extra.suggestedMinutes || (planItem ? planItem.estMinutes : 45);
    const studyMinutes = nextChecked
      ? (rec.studyMinutes === 0
          ? (extra.studyMinutes || defaultFill)
          : (extra.studyMinutes || rec.studyMinutes))
      : (rec.autoFilledMinutes ? 0 : rec.studyMinutes);

    const { suggestedMinutes, ...cleanExtra } = extra;
    const updated = updateRecord(examId, day, {
      ...cleanExtra,
      checkedIn: nextChecked,
      checkedInDate: nextChecked ? today : null,
      checkedInAt: nextChecked ? new Date().toISOString() : null,
      stepsDone: nextSteps,
      studyMinutes,
      autoFilledMinutes: nextChecked ? autoFilled : false
    });

    const logDate = nextChecked ? today : (rec.checkedInDate || today);
    if (!state.dailyLogs[logDate]) {
      state.dailyLogs[logDate] = { gaoxiang: [], ncpAai: [], minutes: 0 };
    }
    const bucket = state.dailyLogs[logDate][examId] || [];
    if (nextChecked) {
      if (!bucket.includes(day)) bucket.push(day);
      state.dailyLogs[logDate][examId] = bucket;
    } else {
      state.dailyLogs[logDate][examId] = bucket.filter((d) => d !== day);
    }

    recomputeDailyMinutes(logDate);
    save();
    return updated;
  }

  function recomputeDailyMinutes(dateStr) {
    if (!state.dailyLogs[dateStr]) return;
    let total = 0;
    for (const examId of ['gaoxiang', 'ncpAai']) {
      const days = state.dailyLogs[dateStr][examId] || [];
      for (const d of days) {
        const r = state.progress[getRecordKey(examId, d)];
        if (r && r.studyMinutes) total += Number(r.studyMinutes);
      }
    }
    state.dailyLogs[dateStr].minutes = total;
  }

  function addStudyMinutes(examId, day, deltaMinutes) {
    const rec = getRecord(examId, day);
    const updated = updateRecord(examId, day, {
      studyMinutes: Math.max(0, rec.studyMinutes + deltaMinutes),
      autoFilledMinutes: false
    });
    const today = getTodayStr();
    if (!state.dailyLogs[today]) {
      state.dailyLogs[today] = { gaoxiang: [], ncpAai: [], minutes: 0 };
    }
    if (rec.checkedInDate) {
      recomputeDailyMinutes(rec.checkedInDate);
    } else {
      state.dailyLogs[today].minutes = (state.dailyLogs[today].minutes || 0) + deltaMinutes;
    }
    save();
    return updated;
  }

  function getStats() {
    const today = getTodayStr();
    const gxPlan = getPlan('gaoxiang');
    const ncpPlan = getPlan('ncpAai');

    let gxDone = 0;
    let ncpDone = 0;
    let totalMinutes = 0;
    const weakItems = [];

    for (const item of gxPlan) {
      const r = state.progress[getRecordKey('gaoxiang', item.day)];
      if (r) {
        if (r.checkedIn) gxDone++;
        totalMinutes += Number(r.studyMinutes || 0);
        if (r.mastery === 'fuzzy' && (r.checkedIn || r.note || r.studyMinutes > 0)) {
          weakItems.push({ examId: 'gaoxiang', item, record: r });
        }
      }
    }
    for (const item of ncpPlan) {
      const r = state.progress[getRecordKey('ncpAai', item.day)];
      if (r) {
        if (r.checkedIn) ncpDone++;
        totalMinutes += Number(r.studyMinutes || 0);
        if (r.mastery === 'fuzzy' && (r.checkedIn || r.note || r.studyMinutes > 0)) {
          weakItems.push({ examId: 'ncpAai', item, record: r });
        }
      }
    }

    const activeDates = new Set();
    Object.entries(state.dailyLogs).forEach(([dateStr, log]) => {
      if ((log.gaoxiang && log.gaoxiang.length > 0) || (log.ncpAai && log.ncpAai.length > 0)) {
        activeDates.add(dateStr);
      }
    });

    let streak = 0;
    const cursor = new Date();
    const todayCheckedCount =
      ((state.dailyLogs[today]?.gaoxiang?.length || 0) > 0 ? 1 : 0) +
      ((state.dailyLogs[today]?.ncpAai?.length || 0) > 0 ? 1 : 0);

    if (!activeDates.has(today)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${d}`;
      if (activeDates.has(key)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    const todayMinutes = state.dailyLogs[today]?.minutes || 0;

    return {
      today,
      todayCheckedCount,
      todayMinutes,
      streak,
      totalActiveDays: activeDates.size,
      totalCheckIns: gxDone + ncpDone,
      totalMinutes,
      gxDone,
      gxTotal: gxPlan.length,
      ncpDone,
      ncpTotal: ncpPlan.length,
      weakItems
    };
  }

  function updateSchedule(examId, patch) {
    state.schedules[examId] = {
      ...state.schedules[examId],
      ...patch
    };
    save();
  }

  function toggleChecklist(examId, key) {
    const current = state.schedules[examId].checklist[key];
    state.schedules[examId].checklist[key] = !current;
    save();
  }

  function setTheme(theme) {
    state.theme = theme;
    save();
  }

  function setExamFilter(filter) {
    state.activeExamFilter = filter;
    save();
  }

  function setTodayTimeOverride(minutesOrNull) {
    const today = getTodayStr();
    if (!state.timePrefs) {
      state.timePrefs = { useCustomDefault: false, weekdayDefault: 75, weekendDefault: 120, dailyOverrides: {} };
    }
    if (minutesOrNull === null || minutesOrNull === undefined) {
      delete state.timePrefs.dailyOverrides[today];
    } else {
      state.timePrefs.dailyOverrides[today] = Math.max(15, Math.min(240, Number(minutesOrNull)));
    }
    save();
  }

  function updateDefaultTimePrefs(patch) {
    if (!state.timePrefs) {
      state.timePrefs = { useCustomDefault: false, weekdayDefault: 75, weekendDefault: 120, dailyOverrides: {} };
    }
    state.timePrefs = { ...state.timePrefs, ...patch };
    save();
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `双证备考备份-高项与NCP-${getTodayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || !parsed.schedules) {
      throw new Error('备份文件格式无效');
    }
    if (parsed.schedules.zhongxiang && !parsed.schedules.gaoxiang) {
      state = migrateFromLegacy(parsed);
    } else {
      state = { ...createDefaultState(), ...parsed };
    }
    save();
  }

  function resetAll() {
    state = createDefaultState();
    save();
  }

  return {
    getState: () => state,
    getTodayStr,
    getPlan,
    getRecord,
    updateRecord,
    getActiveDay,
    setSelectedDay,
    toggleCheckIn,
    addStudyMinutes,
    getStats,
    updateSchedule,
    toggleChecklist,
    setTheme,
    setExamFilter,
    setTodayTimeOverride,
    updateDefaultTimePrefs,
    exportJSON,
    importJSON,
    resetAll
  };
})();
