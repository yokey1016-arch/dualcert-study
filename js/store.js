// 本地持久化状态管理（localStorage + JSON 导入导出）
window.StudyStore = (function () {
  const STORAGE_KEY = 'dualcert_studio_state_v1';

  function getTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function createDefaultState() {
    return {
      version: 1,
      theme: 'light',
      activeExamFilter: 'both', // 'both' | 'zhongxiang' | 'ncpAai'
      schedules: {
        zhongxiang: JSON.parse(JSON.stringify(window.EXAM_CONFIG.zhongxiang.defaultSchedule)),
        ncpAai: JSON.parse(JSON.stringify(window.EXAM_CONFIG.ncpAai.defaultSchedule))
      },
      // 当前各科正在查看的天数（留空则自动指向今日待学/今日刚打卡的那一天）
      selectedDay: {
        zhongxiang: null,
        ncpAai: null
      },
      // 每日学习进度与打卡记录
      // key: `${examId}:${day}` -> { checkedIn, checkedInDate, checkedInAt, mastery, note, stepsDone: [bool], studyMinutes }
      progress: {},
      // 打卡历史日志，按日历日期汇总
      // key: 'YYYY-MM-DD' -> { zhongxiang: [dayNum], ncpAai: [dayNum], minutes: number }
      dailyLogs: {},
      // 实际可用时间与灵活排程偏好（未手动修改时使用系统智能默认推荐时长）
      timePrefs: {
        useCustomDefault: false,
        weekdayDefault: 70,
        weekendDefault: 110,
        dailyOverrides: {} // 'YYYY-MM-DD' -> number (minutes)
      },
      notificationsEnabled: false
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return {
        ...def,
        ...parsed,
        schedules: {
          zhongxiang: {
            ...def.schedules.zhongxiang,
            ...(parsed.schedules?.zhongxiang || {}),
            checklist: {
              ...def.schedules.zhongxiang.checklist,
              ...(parsed.schedules?.zhongxiang?.checklist || {})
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
    return examId === 'zhongxiang' ? window.ZHONGXIANG_PLAN : window.NCP_AAI_PLAN;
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
        mastery: existing.mastery || 'good', // 'fuzzy' | 'good' | 'solid'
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

  // 智能计算某科“今天应该学第几天”
  // 规则：
  // 1) 如果用户手动选了某天，优先用 selectedDay
  // 2) 否则，如果今天已经打卡了某一天，展示今天最新打卡的那一天（让用户看到“今日已打卡”状态，也可以点下一天继续学）
  // 3) 否则，展示第一条未打卡的天数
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
    const defaultFill = extra.suggestedMinutes || (planItem ? planItem.estMinutes : 40);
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

    // 同步维护 dailyLogs
    const logDate = nextChecked ? today : (rec.checkedInDate || today);
    if (!state.dailyLogs[logDate]) {
      state.dailyLogs[logDate] = { zhongxiang: [], ncpAai: [], minutes: 0 };
    }
    const bucket = state.dailyLogs[logDate][examId] || [];
    if (nextChecked) {
      if (!bucket.includes(day)) bucket.push(day);
      state.dailyLogs[logDate][examId] = bucket;
    } else {
      state.dailyLogs[logDate][examId] = bucket.filter((d) => d !== day);
    }

    // 重新计算当日总学习分钟数
    recomputeDailyMinutes(logDate);
    save();
    return updated;
  }

  function recomputeDailyMinutes(dateStr) {
    if (!state.dailyLogs[dateStr]) return;
    let total = 0;
    for (const examId of ['zhongxiang', 'ncpAai']) {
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
      studyMinutes: Math.max(0, rec.studyMinutes + deltaMinutes)
    });
    const today = getTodayStr();
    if (!state.dailyLogs[today]) {
      state.dailyLogs[today] = { zhongxiang: [], ncpAai: [], minutes: 0 };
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
    const zxPlan = getPlan('zhongxiang');
    const ncpPlan = getPlan('ncpAai');

    let zxDone = 0;
    let ncpDone = 0;
    let totalMinutes = 0;
    const weakItems = [];

    for (const item of zxPlan) {
      const r = state.progress[getRecordKey('zhongxiang', item.day)];
      if (r) {
        if (r.checkedIn) zxDone++;
        totalMinutes += Number(r.studyMinutes || 0);
        if (r.mastery === 'fuzzy' && (r.checkedIn || r.note || r.studyMinutes > 0)) {
          weakItems.push({ examId: 'zhongxiang', item, record: r });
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

    // 计算连续打卡天数（Streak）
    const activeDates = new Set();
    Object.entries(state.dailyLogs).forEach(([dateStr, log]) => {
      if ((log.zhongxiang && log.zhongxiang.length > 0) || (log.ncpAai && log.ncpAai.length > 0)) {
        activeDates.add(dateStr);
      }
    });

    let streak = 0;
    const cursor = new Date();
    // 如果今天还没打卡，从昨天开始算连续打卡（避免当天还没学习就显示0）
    const todayCheckedCount =
      ((state.dailyLogs[today]?.zhongxiang?.length || 0) > 0 ? 1 : 0) +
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
      totalCheckIns: zxDone + ncpDone,
      totalMinutes,
      zxDone,
      zxTotal: zxPlan.length,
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
      state.timePrefs = { useCustomDefault: false, weekdayDefault: 70, weekendDefault: 110, dailyOverrides: {} };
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
      state.timePrefs = { useCustomDefault: false, weekdayDefault: 70, weekendDefault: 110, dailyOverrides: {} };
    }
    state.timePrefs = { ...state.timePrefs, ...patch };
    save();
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `双证备考备份-${getTodayStr()}.json`;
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
    state = { ...createDefaultState(), ...parsed };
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
