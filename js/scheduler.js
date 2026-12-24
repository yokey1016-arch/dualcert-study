// 动态时间微调 & 灵活排程引擎
// 根据：1) 今日实际可用时间（未手动调整则采用默认推荐时长） 2) 距离双考的剩余天数与剩余任务量
// 自动生成今日最优学习排程（精简微学 / 双考均衡 / 充裕加餐），并动态推算全部剩余任务的预计学习日期
window.AdaptiveScheduler = (function () {
  function parseDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDate(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(dateStr, delta) {
    const dt = parseDate(dateStr);
    dt.setDate(dt.getDate() + delta);
    return formatDate(dt);
  }

  function isWeekend(dateStr) {
    const dow = parseDate(dateStr).getDay();
    return dow === 0 || dow === 6;
  }

  function daysUntil(fromStr, toStr) {
    if (!toStr) return 90;
    const [y1, m1, d1] = fromStr.split('-').map(Number);
    const [y2, m2, d2] = toStr.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }

  function getRemainingItems(examId, store) {
    const plan = store.getPlan(examId);
    return plan.filter((item) => !store.getRecord(examId, item.day).checkedIn);
  }

  // 计算系统智能推荐的默认学习时长（不手动调整时使用）
  function computeRecommendedBudget(state, store) {
    const today = store.getTodayStr();
    const prefs = state.timePrefs || {};
    const weekend = isWeekend(today);

    // 计算两科剩余总分钟与距离考试天数（留出考前 5 天缓冲）
    const zxRem = getRemainingItems('zhongxiang', store);
    const ncpRem = getRemainingItems('ncpAai', store);

    const zxMins = zxRem.reduce((acc, i) => acc + i.estMinutes, 0);
    const ncpMins = ncpRem.reduce((acc, i) => acc + i.estMinutes, 0);

    const zxDays = Math.max(7, daysUntil(today, state.schedules.zhongxiang.examDate) - 5);
    const ncpDays = Math.max(7, daysUntil(today, state.schedules.ncpAai.examDate) - 5);

    const rawNeededPerDay = Math.ceil(zxMins / zxDays + ncpMins / ncpDays);
    // 智能推荐落在合理可持续区间（45~120 分钟），周末比工作日多留 35% 节奏
    const smartWeekday = Math.max(50, Math.min(100, Math.round(rawNeededPerDay / 5) * 5));
    const smartWeekend = Math.max(85, Math.min(150, Math.round((smartWeekday * 1.45) / 5) * 5));

    const defaultWeekday = prefs.useCustomDefault && prefs.weekdayDefault ? prefs.weekdayDefault : smartWeekday;
    const defaultWeekend = prefs.useCustomDefault && prefs.weekendDefault ? prefs.weekendDefault : smartWeekend;
    const defaultToday = weekend ? defaultWeekend : defaultWeekday;

    const overrideMap = prefs.dailyOverrides || {};
    const hasOverrideToday = typeof overrideMap[today] === 'number' && overrideMap[today] > 0;
    const activeMinutes = hasOverrideToday ? overrideMap[today] : defaultToday;

    return {
      today,
      isWeekend: weekend,
      smartWeekday,
      smartWeekend,
      defaultWeekday,
      defaultWeekend,
      defaultToday,
      hasOverrideToday,
      activeMinutes
    };
  }

  // 计算某科紧迫度（越大越优先）
  function computeExamUrgency(examId, state, store) {
    const today = store.getTodayStr();
    const rem = getRemainingItems(examId, store);
    const remDays = rem.length;
    const remMins = rem.reduce((s, x) => s + x.estMinutes, 0);
    const toExam = daysUntil(today, state.schedules[examId].examDate);
    const effectiveDays = Math.max(1, toExam - 3);
    const urgencyScore = remDays === 0 ? 0 : remMins / effectiveDays;
    return {
      examId,
      remDays,
      remMins,
      toExam,
      urgencyScore
    };
  }

  // 根据给定时长缩放某节任务的学习方式（精简微学 vs 标准精学）
  function adaptTaskForBudget(item, allocatedMinutes) {
    const ratio = allocatedMinutes / item.estMinutes;
    if (ratio >= 0.85) {
      return {
        mode: 'standard',
        modeLabel: '标准精学',
        allocatedMinutes: item.estMinutes,
        whatLimit: item.what.length,
        how: item.how.map((h) => ({ ...h, scaledMinutes: h.minutes, core: true }))
      };
    }

    // 精简微学模式：聚焦前 2~3 个最核心考点，按比例压缩操作时长，保证今天能完成且不断卡！
    const minBudget = Math.max(15, Math.round(allocatedMinutes / 5) * 5);
    const whatLimit = minBudget <= 25 ? Math.min(2, item.what.length) : Math.min(3, item.what.length);
    const totalOrig = item.how.reduce((s, h) => s + h.minutes, 0) || item.estMinutes;
    const adaptedHow = item.how.map((h, idx) => {
      const scaled = Math.max(5, Math.round(((h.minutes / totalOrig) * minBudget) / 5) * 5);
      return {
        ...h,
        scaledMinutes: scaled,
        core: idx < 2 || minBudget >= 30
      };
    });

    return {
      mode: 'compact',
      modeLabel: `⚡ 精简微学 · ${minBudget} 分钟`,
      allocatedMinutes: minBudget,
      whatLimit,
      how: adaptedHow
    };
  }

  // 生成「今日动态排程方案」
  function buildTodayPlan(state, store) {
    const budget = computeRecommendedBudget(state, store);
    const mins = budget.activeMinutes;

    const uZx = computeExamUrgency('zhongxiang', state, store);
    const uNcp = computeExamUrgency('ncpAai', state, store);

    // 决定优先科目（紧迫度更高者排先）
    const ordered = [uNcp, uZx].sort((a, b) => b.urgencyScore - a.urgencyScore);
    const primary = ordered[0].examId;
    const secondary = ordered[1].examId;

    const plan = {
      budget,
      mode: 'balanced', // 'compact' | 'balanced' | 'sprint'
      modeTitle: '双考均衡模式',
      summary: '',
      exams: {
        zhongxiang: { status: 'active', allocatedMinutes: 45, bonusDay: null, reason: '' },
        ncpAai: { status: 'active', allocatedMinutes: 45, bonusDay: null, reason: '' }
      },
      bonusReviewItem: null
    };

    const primaryDay = store.getActiveDay(primary);
    const secondaryDay = store.getActiveDay(secondary);
    const primaryItem = store.getPlan(primary).find((x) => x.day === primaryDay);
    const secondaryItem = store.getPlan(secondary).find((x) => x.day === secondaryDay);

    if (mins <= 35) {
      // 碎片/忙碌时段：单科保底 + 另一科自动顺延，绝不制造焦虑
      plan.mode = 'compact';
      plan.modeTitle = '碎片保底模式';
      plan.exams[primary] = {
        status: 'compact',
        allocatedMinutes: mins,
        bonusDay: null,
        reason: `距考更紧迫，优先用 ${mins} 分钟保底推进核心考点`
      };
      plan.exams[secondary] = {
        status: 'deferred',
        allocatedMinutes: 0,
        bonusDay: null,
        reason: '今日时间较紧，系统已自动顺延至下一可用日（不影响整体进度）'
      };
      const pName = window.EXAM_CONFIG[primary].shortName;
      const sName = window.EXAM_CONFIG[secondary].shortName;
      plan.summary = `今日仅安排 ${mins} 分钟：优先保住「${pName}」核心考点并压缩练习步长，「${sName}」自动平滑顺延。`;
    } else if (mins < 75) {
      // 轻量双考：双科各压缩一点，保证双不断卡
      plan.mode = 'light';
      plan.modeTitle = '双考轻学模式';
      const pAlloc = Math.round((mins * 0.56) / 5) * 5;
      const sAlloc = Math.max(20, mins - pAlloc);
      plan.exams[primary] = {
        status: pAlloc < (primaryItem?.estMinutes || 45) ? 'compact' : 'active',
        allocatedMinutes: pAlloc,
        bonusDay: null,
        reason: `紧迫度较高，分配 ${pAlloc} 分钟重点精学`
      };
      plan.exams[secondary] = {
        status: sAlloc < (secondaryItem?.estMinutes || 45) ? 'compact' : 'active',
        allocatedMinutes: sAlloc,
        bonusDay: null,
        reason: `分配 ${sAlloc} 分钟精简推进，保持双考不断线`
      };
      plan.summary = `按 ${mins} 分钟动态配额：双考并行且自动压缩步骤时长（${window.EXAM_CONFIG[primary].shortName} ${pAlloc}m + ${window.EXAM_CONFIG[secondary].shortName} ${sAlloc}m）。`;
    } else if (mins <= 115) {
      // 标准均衡双考
      plan.mode = 'balanced';
      plan.modeTitle = '双考均衡模式';
      plan.exams.zhongxiang = {
        status: 'active',
        allocatedMinutes: store.getPlan('zhongxiang').find((x) => x.day === store.getActiveDay('zhongxiang'))?.estMinutes || 45,
        bonusDay: null,
        reason: '完整精学今日主线任务'
      };
      plan.exams.ncpAai = {
        status: 'active',
        allocatedMinutes: store.getPlan('ncpAai').find((x) => x.day === store.getActiveDay('ncpAai'))?.estMinutes || 45,
        bonusDay: null,
        reason: '完整精学今日主线任务'
      };
      plan.summary = `按 ${mins} 分钟稳健节奏：双考各完成 1 节完整精学 + 随堂自检，稳步领先考期。`;
    } else {
      // 充裕 / 周末冲刺：双考主线 + 自动加餐（优先薄弱点回炉或紧迫科目超前 +1 节）
      plan.mode = 'sprint';
      plan.modeTitle = '充裕加餐冲刺';
      const baseZx = store.getPlan('zhongxiang').find((x) => x.day === store.getActiveDay('zhongxiang'))?.estMinutes || 45;
      const baseNcp = store.getPlan('ncpAai').find((x) => x.day === store.getActiveDay('ncpAai'))?.estMinutes || 45;
      const extraMins = Math.max(0, mins - baseZx - baseNcp);

      const primaryPlan = store.getPlan(primary);
      const nextUnchecked = primaryPlan.find((x) => x.day > primaryDay && !store.getRecord(primary, x.day).checkedIn);
      const stats = store.getStats();
      if (stats.weakItems.length > 0) {
        plan.bonusReviewItem = stats.weakItems[0];
      }

      plan.exams[primary] = {
        status: 'sprint',
        allocatedMinutes: baseZx + Math.min(extraMins, 50),
        bonusDay: nextUnchecked ? nextUnchecked.day : null,
        reason: nextUnchecked
          ? `今日时间充裕！完成本节后建议直接加餐 Day ${nextUnchecked.day} 提前锁定缓冲`
          : '完成本节主线并集中复盘薄弱点'
      };
      plan.exams[secondary] = {
        status: 'active',
        allocatedMinutes: secondary === 'zhongxiang' ? baseZx : baseNcp,
        bonusDay: null,
        reason: '完成今日完整精学'
      };
      plan.summary = `今日充裕 ${mins} 分钟：完成双考主线后，系统自动为你排入「${window.EXAM_CONFIG[primary].shortName}${nextUnchecked ? ` Day ${nextUnchecked.day}` : ''}」超前加餐${plan.bonusReviewItem ? ' + 1 个薄弱点回炉' : ''}！`;
    }

    return plan;
  }

  // 动态推算每个未完成任务的预计学习日期 + 整体预计完工日与考前缓冲天数
  function projectSchedule(state, store) {
    const budget = computeRecommendedBudget(state, store);
    const today = budget.today;
    const todayPlan = buildTodayPlan(state, store);

    const zxQueue = getRemainingItems('zhongxiang', store).map((i) => ({ ...i }));
    const ncpQueue = getRemainingItems('ncpAai', store).map((i) => ({ ...i }));

    const projectedDates = {
      zhongxiang: {},
      ncpAai: {}
    };

    let dayOffset = 0;
    const maxSimDays = 365;

    while ((zxQueue.length > 0 || ncpQueue.length > 0) && dayOffset < maxSimDays) {
      const dateStr = addDays(today, dayOffset);
      const dayBudget =
        dayOffset === 0
          ? budget.activeMinutes
          : (isWeekend(dateStr) ? budget.defaultWeekend : budget.defaultWeekday);

      let remainingMins = dayBudget;

      // 每天按紧迫度轮流从两科队列消费任务（如果时间太短只做 1 科，充裕则可推进 2~3 节）
      if (dayOffset === 0 && todayPlan.mode === 'compact') {
        const pId = todayPlan.exams.ncpAai.status !== 'deferred' ? 'ncpAai' : 'zhongxiang';
        const q = pId === 'ncpAai' ? ncpQueue : zxQueue;
        if (q.length > 0) {
          const item = q.shift();
          projectedDates[pId][item.day] = dateStr;
        }
      } else {
        // 决定当天先排哪科
        const zxUrg = zxQueue.length === 0 ? -1 : zxQueue.length / Math.max(1, daysUntil(dateStr, state.schedules.zhongxiang.examDate));
        const ncpUrg = ncpQueue.length === 0 ? -1 : ncpQueue.length / Math.max(1, daysUntil(dateStr, state.schedules.ncpAai.examDate));
        const order = ncpUrg >= zxUrg ? ['ncpAai', 'zhongxiang'] : ['zhongxiang', 'ncpAai'];

        let assignedAny = false;
        // 第一轮：尽量各排 1 节（若预算 >= 40m）
        for (const id of order) {
          const q = id === 'ncpAai' ? ncpQueue : zxQueue;
          if (q.length === 0) continue;
          const cost = Math.min(q[0].estMinutes, remainingMins >= 25 ? q[0].estMinutes : 999);
          if (!assignedAny || remainingMins >= Math.round(q[0].estMinutes * 0.55)) {
            const item = q.shift();
            projectedDates[id][item.day] = dateStr;
            remainingMins -= Math.min(item.estMinutes, cost);
            assignedAny = true;
          }
        }
        // 加餐轮：如果还有充裕剩余时长（>= 35m），优先给更紧迫的科目再排 1 节
        let guard = 0;
        while (remainingMins >= 35 && guard < 3) {
          guard++;
          const zU = zxQueue.length === 0 ? -1 : zxQueue.length / Math.max(1, daysUntil(dateStr, state.schedules.zhongxiang.examDate));
          const nU = ncpQueue.length === 0 ? -1 : ncpQueue.length / Math.max(1, daysUntil(dateStr, state.schedules.ncpAai.examDate));
          const pick = nU >= zU ? 'ncpAai' : 'zhongxiang';
          const q = pick === 'ncpAai' ? ncpQueue : zxQueue;
          if (q.length === 0) break;
          const item = q.shift();
          projectedDates[pick][item.day] = dateStr;
          remainingMins -= item.estMinutes;
        }
      }

      dayOffset++;
    }

    function summarizeExam(examId) {
      const dates = Object.values(projectedDates[examId]);
      const finishDate = dates.length > 0 ? dates[dates.length - 1] : today;
      const examDate = state.schedules[examId].examDate;
      const bufferDays = daysUntil(finishDate, examDate);
      let health = 'good';
      let healthText = `预计提前 ${bufferDays} 天完结`;
      if (dates.length === 0) {
        health = 'done';
        healthText = '全部计划已完结';
      } else if (bufferDays < 0) {
        health = 'tight';
        healthText = `按当前时长将超期 ${Math.abs(bufferDays)} 天，建议每日加时`;
      } else if (bufferDays < 7) {
        health = 'warn';
        healthText = `考前仅留 ${bufferDays} 天缓冲，建议周末加餐`;
      }
      return {
        finishDate,
        bufferDays,
        health,
        healthText
      };
    }

    return {
      projectedDates,
      summary: {
        zhongxiang: summarizeExam('zhongxiang'),
        ncpAai: summarizeExam('ncpAai')
      }
    };
  }

  return {
    computeRecommendedBudget,
    adaptTaskForBudget,
    buildTodayPlan,
    projectSchedule
  };
})();
