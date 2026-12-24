// 双证备考台主应用逻辑（含动态时间微调与灵活计划重排）
(function () {
  const Store = window.StudyStore;
  const EXAMS = window.EXAM_CONFIG;
  const Scheduler = window.AdaptiveScheduler;

  const ui = {
    activeTab: 'today', // 'today' | 'roadmap' | 'review' | 'reminders'
    roadmapExam: 'zhongxiang',
    roadmapFilter: 'all', // 'all' | 'todo' | 'done' | 'fuzzy'
    roadmapSearch: '',
    expandedAnswers: {}, // `${examId}:${day}` -> bool
    forceExpandDeferred: {}, // examId -> bool
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    calSelectedDate: Store.getTodayStr(),
    timers: {
      zhongxiang: { running: false, seconds: 0, intervalId: null },
      ncpAai: { running: false, seconds: 0, intervalId: null }
    }
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function daysBetween(fromDateStr, toDateStr) {
    if (!toDateStr) return null;
    const [y1, m1, d1] = fromDateStr.split('-').map(Number);
    const [y2, m2, d2] = toDateStr.split('-').map(Number);
    const t1 = Date.UTC(y1, m1 - 1, d1);
    const t2 = Date.UTC(y2, m2 - 1, d2);
    return Math.round((t2 - t1) / 86400000);
  }

  function formatChineseDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const weekNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    return `${y}年${m}月${d}日 ${weekNames[dt.getDay()]}`;
  }

  function formatShortMonthDay(dateStr) {
    if (!dateStr) return '';
    const [, m, d] = dateStr.split('-');
    return `${Number(m)}/${Number(d)}`;
  }

  function formatClock(sec) {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function showToast(msg) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2400);
  }

  function applyTheme() {
    const theme = Store.getState().theme;
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#111214' : '#F6F5F0');
  }

  function getRegistrationStatus(examId) {
    const today = Store.getTodayStr();
    const sch = Store.getState().schedules[examId];
    const toRegStart = daysBetween(today, sch.regStart);
    const toRegEnd = daysBetween(today, sch.regEnd);
    const toExam = daysBetween(today, sch.examDate);
    const isNcp = examId === 'ncpAai';

    if (sch.registered) {
      return {
        pillClass: 'ready',
        pillText: isNcp ? '已约考 · 冲刺中' : '已报名 · 备考中',
        regMetricLabel: isNcp ? '约考状态' : '报名状态',
        regNumber: '已完成',
        regUnit: '',
        regSub: isNcp ? '已锁定远程监考时段' : '请留意考前打印准考证',
        urgent: toExam !== null && toExam >= 0 && toExam <= 7
          ? { critical: true, text: `${EXAMS[examId].shortName} 距离考试仅剩 ${toExam} 天！请核对证件与考场/监考环境。` }
          : null,
        toExam
      };
    }

    if (toRegStart !== null && toRegStart <= 0 && (toRegEnd === null || toRegEnd >= 0)) {
      const left = toRegEnd !== null ? toRegEnd : 0;
      return {
        pillClass: 'open',
        pillText: isNcp ? '建议立即约考' : '报名窗口已开启',
        regMetricLabel: isNcp ? '建议约考截止' : '距离报名截止',
        regNumber: String(Math.max(0, left)),
        regUnit: '天',
        regSub: `${sch.regStart} ~ ${sch.regEnd || '待定'}`,
        urgent: {
          critical: true,
          text: isNcp
            ? `【约考提醒】已进入 NCP-AAI 建议约考窗口（距截止建议日 ${left} 天），请尽快登录 Certiverse 锁定考位！`
            : `【报名已开启】软考中项预计已进入报名期（距截止还剩约 ${left} 天），请立即查看本省软考办通知并完成报名缴费！`
        },
        toExam
      };
    }

    if (toRegStart !== null && toRegStart > 0 && toRegStart <= 14) {
      return {
        pillClass: 'soon',
        pillText: isNcp ? `${toRegStart}天后约考` : `${toRegStart}天后报名`,
        regMetricLabel: isNcp ? '距约考提醒' : '距报名开启',
        regNumber: String(toRegStart),
        regUnit: '天',
        regSub: `${sch.regStart} ~ ${sch.regEnd || ''}`,
        urgent: {
          critical: false,
          text: isNcp
            ? `【约考临近】距离 NCP-AAI 建议约考日还有 ${toRegStart} 天（${sch.regStart}），可提前注册 Certiverse 账号。`
            : `【报名临近】距离软考中项预计报名窗口仅剩 ${toRegStart} 天（${sch.regStart}），请提前准备好实名认证与白底证件照！`
        },
        toExam
      };
    }

    return {
      pillClass: 'calm',
      pillText: toRegStart !== null && toRegStart > 0
        ? (isNcp ? 'On-Demand 随时可约' : `距报名 ${toRegStart} 天`)
        : '请校准日期',
      regMetricLabel: isNcp ? '距约考提醒' : '距报名开启',
      regNumber: toRegStart !== null && toRegStart >= 0 ? String(toRegStart) : '已过',
      regUnit: toRegStart !== null && toRegStart >= 0 ? '天' : '',
      regSub: `${sch.regStart || '未设'} ~ ${sch.regEnd || '未设'}`,
      urgent: null,
      toExam
    };
  }

  function renderUrgentBanner() {
    const slot = document.getElementById('urgent-banner-slot');
    const alerts = [getRegistrationStatus('zhongxiang').urgent, getRegistrationStatus('ncpAai').urgent].filter(Boolean);
    if (alerts.length === 0) {
      slot.innerHTML = '';
      return;
    }
    const top = alerts.find((a) => a.critical) || alerts[0];
    slot.innerHTML = `
      <div class="urgent-banner ${top.critical ? 'critical' : ''}">
        <div class="urgent-banner-inner">
          <span>${escapeHtml(top.text)}</span>
          <button class="urgent-banner-action" data-go-tab="reminders">查看考务与清单 →</button>
        </div>
      </div>
    `;
  }

  function renderCountdownStrip(projection) {
    const stats = Store.getStats();
    const cards = [
      { id: 'zhongxiang', cls: 'exam-zx', tagCls: 'zx', done: stats.zxDone, total: stats.zxTotal },
      { id: 'ncpAai', cls: 'exam-ncp', tagCls: 'ncp', done: stats.ncpDone, total: stats.ncpTotal }
    ];

    return `
      <section class="countdown-grid" aria-label="双考报名与考试倒计时">
        ${cards.map((c) => {
          const cfg = EXAMS[c.id];
          const sch = Store.getState().schedules[c.id];
          const reg = getRegistrationStatus(c.id);
          const proj = projection.summary[c.id];
          const pct = Math.round((c.done / c.total) * 100);
          const examNum = reg.toExam === null ? '--' : (reg.toExam >= 0 ? String(reg.toExam) : '已过');
          const examUnit = reg.toExam !== null && reg.toExam >= 0 ? '天' : '';
          return `
            <article class="countdown-card ${c.cls}">
              <div class="countdown-top">
                <div>
                  <div class="countdown-title-row">
                    <span class="countdown-name">${escapeHtml(cfg.name)}</span>
                    <span class="exam-tag ${c.tagCls}">${escapeHtml(cfg.shortName)}</span>
                  </div>
                </div>
                <span class="status-pill ${reg.pillClass}">${escapeHtml(reg.pillText)}</span>
              </div>

              <div class="countdown-metrics">
                <div class="metric-box">
                  <div class="metric-label"><span>${escapeHtml(reg.regMetricLabel)}</span></div>
                  <div class="metric-value">${escapeHtml(reg.regNumber)}<span>${escapeHtml(reg.regUnit)}</span></div>
                  <div class="metric-date">${escapeHtml(reg.regSub)}</div>
                </div>
                <div class="metric-box">
                  <div class="metric-label"><span>距离考试日</span></div>
                  <div class="metric-value">${escapeHtml(examNum)}<span>${escapeHtml(examUnit)}</span></div>
                  <div class="metric-date">${escapeHtml(sch.examDate || '未设置')}</div>
                </div>
              </div>

              <div class="countdown-foot">
                <div class="mini-progress-wrap">
                  <span>进度 ${c.done}/${c.total}</span>
                  <div class="mini-progress-bar">
                    <div class="mini-progress-fill ${c.tagCls}" style="width:${pct}%"></div>
                  </div>
                  <span title="按当前学习节奏动态推算">${escapeHtml(proj.healthText)}</span>
                </div>
                <button class="link-btn" data-open-schedule="${c.id}">校准日期</button>
              </div>
            </article>
          `;
        }).join('')}
      </section>
    `;
  }

  function renderBudgetPanel(todayPlan, projection) {
    const b = todayPlan.budget;
    const isAuto = !b.hasOverrideToday;
    const presets = [
      { label: `默认推荐 (${b.defaultToday}m)`, value: 'auto', active: isAuto },
      { label: '25m 碎片', value: 25, active: !isAuto && b.activeMinutes === 25 },
      { label: '45m 忙碌', value: 45, active: !isAuto && b.activeMinutes === 45 },
      { label: '90m 标准', value: 90, active: !isAuto && b.activeMinutes === 90 },
      { label: '150m 冲刺', value: 150, active: !isAuto && b.activeMinutes === 150 }
    ];

    const zxProj = projection.summary.zhongxiang;
    const ncpProj = projection.summary.ncpAai;

    return `
      <section class="budget-panel" aria-label="今日实际可用时长与动态计划">
        <div class="budget-top">
          <div class="budget-title-group">
            <span class="budget-title">今日可用学习时长</span>
            <span class="mode-badge ${todayPlan.mode}">${escapeHtml(todayPlan.modeTitle)}</span>
            <span style="font-size:12px;color:var(--text-muted);">
              ${isAuto
                ? `未手动调整，当前按${b.isWeekend ? '周末' : '工作日'}默认推荐自动排程`
                : `已按今日实际空闲手动微调（明天自动恢复默认推荐 ${b.defaultWeekday}m / 周末 ${b.defaultWeekend}m）`}
            </span>
          </div>
          <button class="link-btn" id="btn-open-time-prefs">设置工作日/周末默认时长</button>
        </div>

        <div class="budget-controls">
          ${presets.map((p) => `
            <button class="time-chip ${p.active ? 'active' : ''}" data-set-today-time="${p.value}">
              ${escapeHtml(p.label)}
            </button>
          `).join('')}

          <div class="budget-slider-wrap">
            <input
              id="today-time-slider"
              class="budget-slider"
              type="range"
              min="15"
              max="210"
              step="5"
              value="${b.activeMinutes}"
              aria-label="精细调节今日可用分钟数"
            />
            <span class="budget-minutes-readout" id="today-time-readout">${b.activeMinutes} 分钟</span>
          </div>
        </div>

        <div class="budget-summary-row">
          <span>📋 ${escapeHtml(todayPlan.summary)}</span>
          <div class="projection-pills">
            <span class="proj-pill ${ncpProj.health}">NCP-AAI 预计 ${escapeHtml(ncpProj.finishDate.slice(5))} 完结</span>
            <span class="proj-pill ${zxProj.health}">中项 预计 ${escapeHtml(zxProj.finishDate.slice(5))} 完结</span>
          </div>
        </div>
      </section>
    `;
  }

  function renderStudyCard(examId, todayPlan, projection) {
    const cfg = EXAMS[examId];
    const plan = Store.getPlan(examId);
    const activeDay = Store.getActiveDay(examId);
    const item = plan.find((p) => p.day === activeDay) || plan[0];
    const rec = Store.getRecord(examId, item.day);
    const cls = examId === 'zhongxiang' ? 'exam-zx' : 'exam-ncp';
    const tagCls = examId === 'zhongxiang' ? 'zx' : 'ncp';
    const ansKey = `${examId}:${item.day}`;
    const showAns = Boolean(ui.expandedAnswers[ansKey]);
    const timer = ui.timers[examId];
    const stepsCompleted = rec.stepsDone.filter(Boolean).length;
    const priorityCls = item.priority === '核心拉分' ? 'high' : (item.priority === '高频必考' ? 'mid' : '');

    const examSched = todayPlan.exams[examId];
    const isDeferred = examSched.status === 'deferred' && !rec.checkedIn && !ui.forceExpandDeferred[examId];
    const adapted = Scheduler.adaptTaskForBudget(item, examSched.allocatedMinutes || item.estMinutes);

    // 若今日时间太紧张被引擎自动顺延（且用户尚未强制展开）
    if (isDeferred) {
      const nextDate = projection.projectedDates[examId][item.day] || '明天';
      return `
        <article class="study-card ${cls}" data-card-exam="${examId}">
          <div class="study-card-header">
            <div class="card-eyebrow">
              <span class="exam-tag ${tagCls}">${escapeHtml(cfg.shortName)} · Day ${item.day}/${plan.length}</span>
              <span class="deferred-badge">今日已自动顺延</span>
            </div>
            <h2 class="study-card-title">${escapeHtml(item.title)}</h2>
            <div class="study-card-sub">
              <span>${escapeHtml(item.module)}</span>
              <span>·</span>
              <span>动态顺延至预计 ${escapeHtml(formatShortMonthDay(nextDate))}</span>
            </div>
          </div>
          <div class="deferred-card-body">
            <p style="font-size:13.5px;color:var(--text-secondary);">
              ${escapeHtml(examSched.reason)}（${escapeHtml(projection.summary[examId].healthText)}）。
            </p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button class="secondary-btn" data-expand-deferred="${examId}">我还有空，今天也学这节</button>
            </div>
          </div>
        </article>
      `;
    }

    return `
      <article class="study-card ${cls} ${rec.checkedIn ? 'checked-in' : ''}" data-card-exam="${examId}">
        <div class="study-card-header">
          <div class="card-eyebrow">
            <span class="exam-tag ${tagCls}">${escapeHtml(cfg.shortName)} · ${escapeHtml(item.phase)}</span>
            <div class="day-nav">
              <button class="day-step-btn" data-day-shift="${examId}:-1" ${item.day <= 1 ? 'disabled' : ''} title="上一天">‹</button>
              <span class="day-pill-text">Day ${item.day}/${plan.length}</span>
              <button class="day-step-btn" data-day-shift="${examId}:1" ${item.day >= plan.length ? 'disabled' : ''} title="下一天">›</button>
            </div>
          </div>

          <h2 class="study-card-title">${escapeHtml(item.title)}</h2>
          <div class="study-card-sub">
            <span>${escapeHtml(item.module)}</span>
            <span>·</span>
            <span class="priority-badge ${priorityCls}">${escapeHtml(item.priority)}</span>
            <span>·</span>
            <span>${adapted.mode === 'compact' ? `动态压缩至 ${adapted.allocatedMinutes} 分钟（原 ${item.estMinutes}m）` : `建议 ${item.estMinutes} 分钟`}</span>
            ${rec.checkedIn ? `<span class="status-pill ready">✓ 已于 ${escapeHtml(rec.checkedInDate || '')} 打卡</span>` : ''}
          </div>
        </div>

        <div class="study-card-body">
          ${adapted.mode === 'compact' && !rec.checkedIn ? `
            <div class="adapt-banner compact">
              <span>${escapeHtml(adapted.modeLabel)}：聚焦前 ${adapted.whatLimit} 个必拿核心点并压缩练习步长，确保今天不断卡！</span>
            </div>
          ` : ''}

          ${examSched.status === 'sprint' && examSched.bonusDay ? `
            <div class="adapt-banner sprint">
              <span>🚀 ${escapeHtml(examSched.reason)}</span>
              <button class="btn-xs" data-jump-study="${examId}:${examSched.bonusDay}">去加餐 Day ${examSched.bonusDay} →</button>
            </div>
          ` : ''}

          <!-- 今天学什么 -->
          <section>
            <div class="section-label">
              <span>一、今天学什么（核心考点）</span>
              <span class="hint">${adapted.mode === 'compact' ? `精简聚焦 ${adapted.whatLimit}/${item.what.length} 核心点` : `${item.what.length} 个要点 · 直击考纲`}</span>
            </div>
            <ul class="what-list">
              ${item.what.map((point, idx) => {
                const isOpt = adapted.mode === 'compact' && idx >= adapted.whatLimit;
                return `<li class="what-item ${isOpt ? 'optional' : ''}">${escapeHtml(point)}${isOpt ? '<span class="optional-tag">有余力再看</span>' : ''}</li>`;
              }).join('')}
            </ul>
          </section>

          <!-- 今天怎么学 -->
          <section>
            <div class="section-label">
              <span>二、今天怎么学（照做清单）</span>
              <span class="hint">已完成 ${stepsCompleted}/${item.how.length} 步</span>
            </div>
            <div class="how-list">
              ${adapted.how.map((step, idx) => {
                const done = Boolean(rec.stepsDone[idx]);
                const timeText = adapted.mode === 'compact' && step.scaledMinutes !== step.minutes
                  ? `${step.scaledMinutes}m (原${step.minutes}m)`
                  : `${step.minutes} min`;
                return `
                  <div class="how-step ${done ? 'done' : ''}" data-toggle-step="${examId}:${item.day}:${idx}">
                    <span class="how-checkbox">${done ? '✓' : ''}</span>
                    <div class="how-content">
                      <span class="how-meta">
                        <span class="how-tag">${escapeHtml(step.tag)}</span>
                        <span class="how-min">${escapeHtml(timeText)}</span>
                      </span>
                      <span class="how-text">${escapeHtml(step.text)}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <!-- 随堂自检 -->
          <section>
            <div class="section-label">
              <span>三、学完自检（验收今天学没学会）</span>
            </div>
            <div class="self-check-box">
              <div class="self-check-q">${escapeHtml(item.selfCheck.q)}</div>
              <button class="self-check-toggle" data-toggle-answer="${ansKey}">
                ${showAns ? '收起参考答案' : '遮住想 10 秒 → 查看参考答案'}
              </button>
              ${showAns ? `<div class="self-check-a"><strong>参考要点：</strong>${escapeHtml(item.selfCheck.a)}</div>` : ''}
            </div>
          </section>

          <!-- 专注计时 + 掌握度 + 复盘 + 打卡 -->
          <section class="checkin-panel">
            <div class="timer-row">
              <div class="timer-display">
                <span class="timer-clock" id="clock-${examId}">${formatClock(timer.seconds)}</span>
                <span class="timer-sub">本天累计 ${rec.studyMinutes} 分钟</span>
              </div>
              <div class="timer-controls">
                <button class="btn-xs ${timer.running ? 'running' : ''}" data-timer-toggle="${examId}:${item.day}">
                  ${timer.running ? '暂停计时' : '开始专注'}
                </button>
                <button class="btn-xs" data-add-min="${examId}:${item.day}:15">+15分</button>
              </div>
            </div>

            <div class="mastery-row">
              <span class="mastery-label">今日掌握度</span>
              <div class="mastery-pills">
                ${[
                  { k: 'fuzzy', label: '模糊 · 待复习' },
                  { k: 'good', label: '基本懂了' },
                  { k: 'solid', label: '稳拿分' }
                ].map((m) => `
                  <button class="mastery-btn ${rec.mastery === m.k ? 'active' : ''}" data-mastery="${m.k}" data-set-mastery="${examId}:${item.day}:${m.k}">
                    ${m.label}
                  </button>
                `).join('')}
              </div>
            </div>

            <textarea
              class="note-input"
              placeholder="一句复盘 / 卡壳错题关键词（选填，自动保存）..."
              data-note-input="${examId}:${item.day}"
            >${escapeHtml(rec.note)}</textarea>

            <div class="checkin-actions">
              <button class="btn-checkin ${rec.checkedIn ? 'is-done' : ''}" data-checkin="${examId}:${item.day}:${adapted.allocatedMinutes}">
                ${rec.checkedIn ? '✓ 今日已完成打卡（点击可撤销）' : '✓ 学完了，立即打卡'}
              </button>
              ${rec.checkedIn && item.day < plan.length ? `
                <button class="btn-next-day" data-day-shift="${examId}:1">提前学下一天 →</button>
              ` : ''}
            </div>
          </section>
        </div>
      </article>
    `;
  }

  function renderTodayView() {
    const state = Store.getState();
    const stats = Store.getStats();
    const filter = state.activeExamFilter;
    const todayPlan = Scheduler.buildTodayPlan(state, Store);
    const projection = Scheduler.projectSchedule(state, Store);
    const examsToShow = filter === 'both' ? ['zhongxiang', 'ncpAai'] : [filter];

    return `
      ${renderCountdownStrip(projection)}

      ${renderBudgetPanel(todayPlan, projection)}

      <section class="today-bar">
        <div class="today-meta">
          <span class="today-date-label">${escapeHtml(formatChineseDate(stats.today))}</span>
          <span class="stat-chip streak">🔥 连续打卡 ${stats.streak} 天</span>
          <span class="stat-chip ${stats.todayCheckedCount === 2 ? 'done-all' : ''}">
            今日已打 ${stats.todayCheckedCount}/2 卡
          </span>
          <span class="stat-chip">⏱ 今日专注 ${stats.todayMinutes} 分钟</span>
        </div>
        <div class="segmented" role="tablist" aria-label="视图筛选">
          <button class="seg-btn ${filter === 'both' ? 'active' : ''}" data-exam-filter="both">双考并行</button>
          <button class="seg-btn ${filter === 'zhongxiang' ? 'active' : ''}" data-exam-filter="zhongxiang">仅看中项</button>
          <button class="seg-btn ${filter === 'ncpAai' ? 'active' : ''}" data-exam-filter="ncpAai">仅看 NCP-AAI</button>
        </div>
      </section>

      <section class="study-cards-grid ${examsToShow.length === 1 ? 'single' : ''}">
        ${examsToShow.map((id) => renderStudyCard(id, todayPlan, projection)).join('')}
      </section>
    `;
  }

  function renderRoadmapView() {
    const state = Store.getState();
    const examId = ui.roadmapExam;
    const plan = Store.getPlan(examId);
    const projection = Scheduler.projectSchedule(state, Store);
    const projDates = projection.projectedDates[examId] || {};
    const projSummary = projection.summary[examId];
    const keyword = ui.roadmapSearch.trim().toLowerCase();

    const filtered = plan.filter((item) => {
      const rec = Store.getRecord(examId, item.day);
      if (ui.roadmapFilter === 'todo' && rec.checkedIn) return false;
      if (ui.roadmapFilter === 'done' && !rec.checkedIn) return false;
      if (ui.roadmapFilter === 'fuzzy' && rec.mastery !== 'fuzzy') return false;
      if (keyword) {
        const hay = `${item.title} ${item.module} ${item.phase} ${item.what.join(' ')}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });

    const groups = [];
    const map = new Map();
    for (const item of filtered) {
      if (!map.has(item.phase)) {
        const g = { phase: item.phase, items: [] };
        map.set(item.phase, g);
        groups.push(g);
      }
      map.get(item.phase).items.push(item);
    }

    const doneCount = plan.filter((p) => Store.getRecord(examId, p.day).checkedIn).length;

    return `
      <div class="toolbar-card">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div class="segmented">
            <button class="seg-btn ${examId === 'zhongxiang' ? 'active' : ''}" data-roadmap-exam="zhongxiang">
              软考中项（45天）
            </button>
            <button class="seg-btn ${examId === 'ncpAai' ? 'active' : ''}" data-roadmap-exam="ncpAai">
              NCP-AAI（42天）
            </button>
          </div>
          <div class="segmented">
            <button class="seg-btn ${ui.roadmapFilter === 'all' ? 'active' : ''}" data-roadmap-filter="all">全部</button>
            <button class="seg-btn ${ui.roadmapFilter === 'todo' ? 'active' : ''}" data-roadmap-filter="todo">未打卡</button>
            <button class="seg-btn ${ui.roadmapFilter === 'done' ? 'active' : ''}" data-roadmap-filter="done">已打卡</button>
            <button class="seg-btn ${ui.roadmapFilter === 'fuzzy' ? 'active' : ''}" data-roadmap-filter="fuzzy">模糊需复习</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="proj-pill ${projSummary.health}">
            动态预计 ${escapeHtml(projSummary.finishDate)} 完结（${escapeHtml(projSummary.healthText)}）
          </span>
          <span style="font-size:12.5px;color:var(--text-muted);">已完成 ${doneCount}/${plan.length}</span>
          <input
            id="roadmap-search-input"
            class="search-input"
            type="search"
            placeholder="搜索考点，如 挣值 / 配置库 / MCP / NIM..."
            value="${escapeHtml(ui.roadmapSearch)}"
          />
        </div>
      </div>

      ${groups.length === 0
        ? `<div class="panel-card"><div class="empty-state">没有匹配的每日计划条目，换个筛选条件或关键词试试。</div></div>`
        : groups.map((g) => {
            const gDone = g.items.filter((i) => Store.getRecord(examId, i.day).checkedIn).length;
            return `
              <section class="phase-group">
                <div class="phase-header">
                  <span class="phase-title">${escapeHtml(g.phase)}</span>
                  <span class="phase-count">${gDone} / ${g.items.length} 已完成</span>
                </div>
                <div class="roadmap-grid">
                  ${g.items.map((item) => {
                    const rec = Store.getRecord(examId, item.day);
                    const pDate = projDates[item.day];
                    const masteryLabel = rec.checkedIn
                      ? (rec.mastery === 'fuzzy' ? '🔴 模糊' : rec.mastery === 'solid' ? '🟢 稳拿分' : '🔵 基本懂了')
                      : '待学习';
                    return `
                      <div class="roadmap-item ${rec.checkedIn ? 'done' : ''}" data-jump-study="${examId}:${item.day}">
                        <div class="roadmap-item-top">
                          <div style="display:flex;align-items:center;gap:6px;">
                            <span class="roadmap-day-badge">Day ${item.day}</span>
                            ${rec.checkedIn
                              ? `<span style="font-size:11.5px;color:var(--ncp);font-weight:600;">✓ ${escapeHtml(formatShortMonthDay(rec.checkedInDate))}</span>`
                              : (pDate ? `<span class="proj-date-tag">预计 ${escapeHtml(formatShortMonthDay(pDate))}</span>` : '')
                            }
                          </div>
                          <span class="priority-badge ${item.priority === '核心拉分' ? 'high' : item.priority === '高频必考' ? 'mid' : ''}">${escapeHtml(item.priority)}</span>
                        </div>
                        <div class="roadmap-item-title">${escapeHtml(item.title)}</div>
                        <div class="roadmap-item-mod">${escapeHtml(item.module)}</div>
                        <div class="roadmap-item-foot">
                          <span>${rec.checkedIn ? '✓ ' : ''}${masteryLabel}</span>
                          <span>约 ${item.estMinutes} 分钟 → 去学习</span>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </section>
            `;
          }).join('')
      }
    `;
  }

  function renderCalendarHTML() {
    const y = ui.calYear;
    const m = ui.calMonth;
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const logs = Store.getState().dailyLogs;
    const today = Store.getTodayStr();
    const dows = ['日', '一', '二', '三', '四', '五', '六'];

    let cells = dows.map((d) => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < firstDay; i++) {
      cells += `<div class="cal-cell empty"></div>`;
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const log = logs[dateStr];
      const hasZx = log && log.zhongxiang && log.zhongxiang.length > 0;
      const hasNcp = log && log.ncpAai && log.ncpAai.length > 0;
      const isToday = dateStr === today;
      const isSel = dateStr === ui.calSelectedDate;
      cells += `
        <button class="cal-cell ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-select="${dateStr}">
          <span>${day}</span>
          <span class="cal-dots">
            ${hasZx ? '<span class="cal-dot zx" title="中项已打卡"></span>' : ''}
            ${hasNcp ? '<span class="cal-dot ncp" title="NCP-AAI已打卡"></span>' : ''}
          </span>
        </button>
      `;
    }

    const selLog = logs[ui.calSelectedDate];
    let detailHtml = `<strong>${escapeHtml(ui.calSelectedDate)}</strong> · 当日暂无打卡记录`;
    if (selLog && ((selLog.zhongxiang?.length || 0) > 0 || (selLog.ncpAai?.length || 0) > 0)) {
      const lines = [];
      for (const d of (selLog.zhongxiang || [])) {
        const p = Store.getPlan('zhongxiang').find((x) => x.day === d);
        const r = Store.getRecord('zhongxiang', d);
        lines.push(`<div><span class="exam-tag zx">中项 Day ${d}</span> ${escapeHtml(p?.title || '')}${r.note ? `<div style="margin-top:4px;color:var(--text-muted);">复盘：${escapeHtml(r.note)}</div>` : ''}</div>`);
      }
      for (const d of (selLog.ncpAai || [])) {
        const p = Store.getPlan('ncpAai').find((x) => x.day === d);
        const r = Store.getRecord('ncpAai', d);
        lines.push(`<div><span class="exam-tag ncp">NCP-AAI Day ${d}</span> ${escapeHtml(p?.title || '')}${r.note ? `<div style="margin-top:4px;color:var(--text-muted);">复盘：${escapeHtml(r.note)}</div>` : ''}</div>`);
      }
      detailHtml = `
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
          <strong>${escapeHtml(ui.calSelectedDate)} 打卡记录</strong>
          <span style="color:var(--text-muted);">专注 ${selLog.minutes || 0} 分钟</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">${lines.join('')}</div>
      `;
    }

    return `
      <div class="panel-card">
        <div class="panel-head">
          <div class="panel-title">打卡日历</div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button class="btn-xs" data-cal-month="-1">‹ 上月</button>
            <span style="font-family:var(--font-mono);font-size:13px;font-weight:700;">${y}-${String(m + 1).padStart(2, '0')}</span>
            <button class="btn-xs" data-cal-month="1">下月 ›</button>
          </div>
        </div>
        <div class="calendar-grid">${cells}</div>
        <div style="display:flex;gap:14px;margin-top:12px;font-size:12px;color:var(--text-muted);">
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="cal-dot zx"></span>软考中项已打卡</span>
          <span style="display:inline-flex;align-items:center;gap:5px;"><span class="cal-dot ncp"></span>NCP-AAI 已打卡</span>
        </div>
        <div class="cal-detail">${detailHtml}</div>
      </div>
    `;
  }

  function renderReviewView() {
    const stats = Store.getStats();
    const totalDays = stats.zxTotal + stats.ncpTotal;
    const totalPct = Math.round((stats.totalCheckIns / totalDays) * 100);
    const hours = (stats.totalMinutes / 60).toFixed(1);

    return `
      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">连续打卡天数</div>
          <div class="kpi-value">${stats.streak} <span style="font-size:14px;font-weight:500;">天</span></div>
          <div class="kpi-sub">累计活跃 ${stats.totalActiveDays} 天</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">双考总完成度</div>
          <div class="kpi-value">${totalPct}%</div>
          <div class="kpi-sub">中项 ${stats.zxDone}/${stats.zxTotal} · NCP ${stats.ncpDone}/${stats.ncpTotal}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">累计专注学习</div>
          <div class="kpi-value">${hours} <span style="font-size:14px;font-weight:500;">小时</span></div>
          <div class="kpi-sub">共 ${stats.totalMinutes} 分钟</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">待复习薄弱点</div>
          <div class="kpi-value">${stats.weakItems.length} <span style="font-size:14px;font-weight:500;">个</span></div>
          <div class="kpi-sub">标为“模糊”的考点会自动汇总</div>
        </div>
      </section>

      <section class="review-layout">
        ${renderCalendarHTML()}

        <div class="panel-card">
          <div class="panel-head">
            <div class="panel-title">薄弱点待复习清单</div>
            <span style="font-size:12px;color:var(--text-muted);">自动收集标为“模糊”的考点</span>
          </div>
          ${stats.weakItems.length === 0
            ? `<div class="empty-state">目前没有标记为“模糊”的薄弱点。<br/>在每日打卡时把卡壳的内容标为「模糊 · 待复习」，会自动汇总到这里方便考前清零。</div>`
            : `<div class="weak-list">
                ${stats.weakItems.map(({ examId, item, record }) => `
                  <div class="weak-card">
                    <div>
                      <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                        <span class="exam-tag ${examId === 'zhongxiang' ? 'zx' : 'ncp'}">${EXAMS[examId].shortName} Day ${item.day}</span>
                        <strong style="font-size:13.5px;">${escapeHtml(item.title)}</strong>
                      </div>
                      <div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(record.note || item.module)}</div>
                    </div>
                    <button class="btn-xs" data-jump-study="${examId}:${item.day}">去重学 →</button>
                  </div>
                `).join('')}
              </div>`
          }
        </div>
      </section>
    `;
  }

  function renderRemindersView() {
    const state = Store.getState();
    const exams = ['zhongxiang', 'ncpAai'];

    return `
      <div class="toolbar-card">
        <div>
          <div style="font-size:15.5px;font-weight:700;margin-bottom:3px;">报名时间 & 考试时间提醒中心</div>
          <div style="font-size:13px;color:var(--text-muted);">修改考试日期后，所有每日推荐学习时长与动态预计完工日都会自动重新计算。支持一键导出 .ics 导入 iPhone / Mac 日历。</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="primary-btn" id="btn-export-ics-panel">导出系统日历提醒 (.ics)</button>
          <button class="secondary-btn" id="btn-browser-notify">
            ${state.notificationsEnabled ? '✓ 已开启桌面提醒' : '开启浏览器桌面提醒'}
          </button>
        </div>
      </div>

      <section class="reminders-grid">
        ${exams.map((id) => {
          const cfg = EXAMS[id];
          const sch = state.schedules[id];
          const tagCls = id === 'zhongxiang' ? 'zx' : 'ncp';
          return `
            <article class="panel-card">
              <div class="panel-head">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                    <span class="panel-title">${escapeHtml(cfg.name)}</span>
                    <span class="exam-tag ${tagCls}">${escapeHtml(cfg.shortName)}</span>
                  </div>
                  <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(cfg.format)}</div>
                </div>
              </div>

              <div class="form-grid">
                <div class="form-field full">
                  <label>快速选择考季模板</label>
                  <select class="form-input" data-preset-select="${id}">
                    ${cfg.presets.map((p) => `<option value="${p.id}" ${sch.presetId === p.id ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('')}
                    <option value="custom" ${sch.presetId === 'custom' ? 'selected' : ''}>自定义日期</option>
                  </select>
                </div>
                <div class="form-field">
                  <label>${id === 'zhongxiang' ? '报名开启日期（可改本省时间）' : '建议约考提醒日'}</label>
                  <input class="form-input" type="date" value="${escapeHtml(sch.regStart)}" data-schedule-field="${id}:regStart" />
                </div>
                <div class="form-field">
                  <label>${id === 'zhongxiang' ? '报名截止日期' : '建议约考截止日'}</label>
                  <input class="form-input" type="date" value="${escapeHtml(sch.regEnd)}" data-schedule-field="${id}:regEnd" />
                </div>
                <div class="form-field full">
                  <label>目标考试日期</label>
                  <input class="form-input" type="date" value="${escapeHtml(sch.examDate)}" data-schedule-field="${id}:examDate" />
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border);margin-bottom:14px;">
                <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer;">
                  <input type="checkbox" ${sch.registered ? 'checked' : ''} data-toggle-registered="${id}" />
                  <span>${id === 'zhongxiang' ? '我已完成网上报名与缴费' : '我已在 Certiverse 预约锁定考位'}</span>
                </label>
                <a class="secondary-btn" href="${cfg.registrationUrl}" target="_blank" rel="noopener noreferrer" style="padding:5px 10px;font-size:12px;">
                  打开官方报名入口 ↗
                </a>
              </div>

              <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px;">
                <strong>官方渠道：</strong>${escapeHtml(cfg.registrationSite)}<br/>
                <strong>考务提示：</strong>${escapeHtml(cfg.registrationNote)}
              </div>

              <div style="font-size:12.5px;font-weight:700;color:var(--text-secondary);margin-top:12px;">考务准备清单</div>
              <div class="checklist-box">
                ${cfg.checklistItems.map((item) => {
                  const done = Boolean(sch.checklist[item.key]);
                  return `
                    <label class="check-row ${done ? 'done' : ''}">
                      <input type="checkbox" ${done ? 'checked' : ''} data-toggle-check="${id}:${item.key}" />
                      <span>${escapeHtml(item.text)}</span>
                    </label>
                  `;
                }).join('')}
              </div>
            </article>
          `;
        }).join('')}
      </section>
    `;
  }

  function openTimePrefsModal() {
    const state = Store.getState();
    const budget = Scheduler.computeRecommendedBudget(state, Store);
    const prefs = state.timePrefs || {};
    const root = document.getElementById('modal-root');
    root.classList.remove('hidden');
    root.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <span class="modal-title">默认学习时长设置（不手动微调时自动生效）</span>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;">
          系统会根据距离双考的剩余天数，自动算出推荐时长（当前智能推荐：工作日 <strong>${budget.smartWeekday} 分钟</strong>，周末 <strong>${budget.smartWeekend} 分钟</strong>）。你也可以锁定自己的固定习惯。
        </p>

        <div class="form-grid">
          <div class="form-field full">
            <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;">
              <input type="checkbox" id="pref-use-custom" ${prefs.useCustomDefault ? 'checked' : ''} />
              <span>使用我自定义的默认时长（取消勾选则由系统随考期自动推荐）</span>
            </label>
          </div>
          <div class="form-field">
            <label>工作日默认（分钟/天）</label>
            <input class="form-input" id="pref-weekday" type="number" min="20" max="240" step="5" value="${prefs.weekdayDefault || budget.smartWeekday}" />
          </div>
          <div class="form-field">
            <label>周末默认（分钟/天）</label>
            <input class="form-input" id="pref-weekend" type="number" min="30" max="300" step="5" value="${prefs.weekendDefault || budget.smartWeekend}" />
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
          <button class="secondary-btn" id="btn-reset-smart-default">恢复系统智能推荐</button>
          <button class="primary-btn" id="btn-save-time-prefs">保存并重排计划</button>
        </div>
      </div>
    `;
  }

  function openBackupModal() {
    const root = document.getElementById('modal-root');
    root.classList.remove('hidden');
    root.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <span class="modal-title">数据备份、跨端同步与重置</span>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:16px;">
          你的打卡记录、自定义考务时间、复盘笔记和薄弱点自动保存在本地。导出的 JSON 文件可直接与 <strong>iOS 原生 App（DualCertApp）</strong> 互通导入导出！
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="primary-btn" id="modal-export-json">导出 JSON 备份</button>
            <button class="secondary-btn" id="modal-import-json">从 JSON 文件恢复</button>
          </div>
          <button class="link-btn" id="modal-reset-all" style="color:var(--red);">清空重置进度</button>
        </div>
      </div>
    `;
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  function toggleTimer(examId, day) {
    const t = ui.timers[examId];
    if (t.running) {
      clearInterval(t.intervalId);
      t.intervalId = null;
      t.running = false;
      const mins = Math.max(1, Math.round(t.seconds / 60));
      if (t.seconds >= 30) {
        Store.addStudyMinutes(examId, day, mins);
        showToast(`已记录本次专注 ${mins} 分钟`);
      }
      t.seconds = 0;
      render();
    } else {
      t.running = true;
      t.intervalId = setInterval(() => {
        t.seconds += 1;
        const clockEl = document.getElementById(`clock-${examId}`);
        if (clockEl) clockEl.textContent = formatClock(t.seconds);
      }, 1000);
      render();
    }
  }

  function checkAndTriggerBrowserNotification() {
    if (!('Notification' in window)) {
      showToast('当前浏览器不支持桌面通知，推荐使用“导出日历提醒 (.ics)”或 iOS 原生 App');
      return;
    }
    Notification.requestPermission().then((perm) => {
      if (perm === 'granted') {
        Store.getState().notificationsEnabled = true;
        const zx = getRegistrationStatus('zhongxiang');
        const ncp = getRegistrationStatus('ncpAai');
        new Notification('双证备考台 · 提醒已开启', {
          body: `中项距考试 ${zx.toExam} 天（${zx.pillText}）｜NCP-AAI 距考试 ${ncp.toExam} 天（${ncp.pillText}）`
        });
        showToast('桌面通知已开启');
        render();
      } else {
        showToast('未获得浏览器通知权限，可直接导出 .ics 到系统日历');
      }
    });
  }

  function render() {
    applyTheme();
    renderUrgentBanner();

    document.querySelectorAll('.nav-btn, .mobile-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === ui.activeTab);
    });

    const root = document.getElementById('view-root');
    if (ui.activeTab === 'today') {
      root.innerHTML = renderTodayView();
    } else if (ui.activeTab === 'roadmap') {
      root.innerHTML = renderRoadmapView();
    } else if (ui.activeTab === 'review') {
      root.innerHTML = renderReviewView();
    } else if (ui.activeTab === 'reminders') {
      root.innerHTML = renderRemindersView();
    }
  }

  // ========== Event Delegation ==========
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-tab], [data-go-tab], [data-open-schedule], [data-exam-filter], [data-set-today-time], [data-expand-deferred], [data-day-shift], [data-toggle-step], [data-toggle-answer], [data-timer-toggle], [data-add-min], [data-set-mastery], [data-checkin], [data-roadmap-exam], [data-roadmap-filter], [data-jump-study], [data-cal-month], [data-cal-select], [data-close-modal], #btn-export-ics, #btn-export-ics-panel, #btn-theme, #btn-backup, #btn-browser-notify, #btn-open-time-prefs, #btn-save-time-prefs, #btn-reset-smart-default, #modal-export-json, #modal-import-json, #modal-reset-all');
    if (!target) {
      if (e.target.id === 'modal-root') closeModal();
      return;
    }

    if (target.dataset.tab) {
      ui.activeTab = target.dataset.tab;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (target.dataset.goTab) {
      ui.activeTab = target.dataset.goTab;
      render();
      return;
    }

    if (target.dataset.openSchedule) {
      ui.activeTab = 'reminders';
      render();
      return;
    }

    if (target.dataset.examFilter) {
      Store.setExamFilter(target.dataset.examFilter);
      render();
      return;
    }

    if (target.dataset.setTodayTime) {
      const val = target.dataset.setTodayTime;
      ui.forceExpandDeferred = {};
      if (val === 'auto') {
        Store.setTodayTimeOverride(null);
        showToast('已切回默认推荐时长，计划自动均衡排程');
      } else {
        const mins = Number(val);
        Store.setTodayTimeOverride(mins);
        showToast(`已调整今日可用时长为 ${mins} 分钟，计划已自动重排`);
      }
      render();
      return;
    }

    if (target.dataset.expandDeferred) {
      ui.forceExpandDeferred[target.dataset.expandDeferred] = true;
      render();
      return;
    }

    if (target.id === 'btn-open-time-prefs') {
      openTimePrefsModal();
      return;
    }

    if (target.id === 'btn-reset-smart-default') {
      Store.updateDefaultTimePrefs({ useCustomDefault: false });
      Store.setTodayTimeOverride(null);
      showToast('已恢复系统智能推荐节奏');
      closeModal();
      render();
      return;
    }

    if (target.id === 'btn-save-time-prefs') {
      const useCustom = document.getElementById('pref-use-custom').checked;
      const wd = Math.max(20, Math.min(240, Number(document.getElementById('pref-weekday').value) || 70));
      const we = Math.max(30, Math.min(300, Number(document.getElementById('pref-weekend').value) || 110));
      Store.updateDefaultTimePrefs({
        useCustomDefault: useCustom,
        weekdayDefault: wd,
        weekendDefault: we
      });
      showToast('默认学习时长已更新，动态计划已重排');
      closeModal();
      render();
      return;
    }

    if (target.dataset.dayShift) {
      const [examId, deltaStr] = target.dataset.dayShift.split(':');
      const cur = Store.getActiveDay(examId);
      Store.setSelectedDay(examId, cur + Number(deltaStr));
      render();
      return;
    }

    if (target.dataset.toggleStep) {
      const [examId, dayStr, idxStr] = target.dataset.toggleStep.split(':');
      const day = Number(dayStr);
      const idx = Number(idxStr);
      const rec = Store.getRecord(examId, day);
      const steps = [...rec.stepsDone];
      steps[idx] = !steps[idx];
      Store.updateRecord(examId, day, { stepsDone: steps });
      render();
      return;
    }

    if (target.dataset.toggleAnswer) {
      const key = target.dataset.toggleAnswer;
      ui.expandedAnswers[key] = !ui.expandedAnswers[key];
      render();
      return;
    }

    if (target.dataset.timerToggle) {
      const [examId, dayStr] = target.dataset.timerToggle.split(':');
      toggleTimer(examId, Number(dayStr));
      return;
    }

    if (target.dataset.addMin) {
      const [examId, dayStr, minStr] = target.dataset.addMin.split(':');
      Store.addStudyMinutes(examId, Number(dayStr), Number(minStr));
      showToast(`已累加 ${minStr} 分钟学习时长`);
      render();
      return;
    }

    if (target.dataset.setMastery) {
      const [examId, dayStr, mastery] = target.dataset.setMastery.split(':');
      Store.updateRecord(examId, Number(dayStr), { mastery });
      render();
      return;
    }

    if (target.dataset.checkin) {
      const [examId, dayStr, allocStr] = target.dataset.checkin.split(':');
      const day = Number(dayStr);
      const allocMins = Number(allocStr) || 0;
      const t = ui.timers[examId];
      let extraMins = 0;
      if (t.running) {
        clearInterval(t.intervalId);
        t.intervalId = null;
        t.running = false;
        extraMins = Math.round(t.seconds / 60);
        t.seconds = 0;
      }
      const noteEl = document.querySelector(`[data-note-input="${examId}:${day}"]`);
      const note = noteEl ? noteEl.value.trim() : undefined;
      const curRec = Store.getRecord(examId, day);
      const updated = Store.toggleCheckIn(examId, day, {
        ...(note !== undefined ? { note } : {}),
        ...(extraMins > 0
          ? { studyMinutes: curRec.studyMinutes + extraMins }
          : (allocMins > 0 ? { suggestedMinutes: allocMins } : {}))
      });
      if (updated.checkedIn) {
        const stats = Store.getStats();
        showToast(
          stats.todayCheckedCount === 2
            ? `🎉 双证今日打卡全部完成！已连续坚持 ${stats.streak} 天！`
            : `✓ ${EXAMS[examId].shortName} Day ${day} 打卡成功！后续计划已实时顺移`
        );
      } else {
        showToast(`已撤销 ${EXAMS[examId].shortName} Day ${day} 打卡`);
      }
      render();
      return;
    }

    if (target.dataset.roadmapExam) {
      ui.roadmapExam = target.dataset.roadmapExam;
      render();
      return;
    }

    if (target.dataset.roadmapFilter) {
      ui.roadmapFilter = target.dataset.roadmapFilter;
      render();
      return;
    }

    if (target.dataset.jumpStudy) {
      const [examId, dayStr] = target.dataset.jumpStudy.split(':');
      Store.setSelectedDay(examId, Number(dayStr));
      ui.forceExpandDeferred[examId] = true;
      if (Store.getState().activeExamFilter !== 'both' && Store.getState().activeExamFilter !== examId) {
        Store.setExamFilter('both');
      }
      ui.activeTab = 'today';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (target.dataset.calMonth) {
      const delta = Number(target.dataset.calMonth);
      ui.calMonth += delta;
      if (ui.calMonth < 0) { ui.calMonth = 11; ui.calYear -= 1; }
      if (ui.calMonth > 11) { ui.calMonth = 0; ui.calYear += 1; }
      render();
      return;
    }

    if (target.dataset.calSelect) {
      ui.calSelectedDate = target.dataset.calSelect;
      render();
      return;
    }

    if (target.id === 'btn-export-ics' || target.id === 'btn-export-ics-panel') {
      window.ICSExporter.exportAll(Store.getState().schedules);
      showToast('已下载 .ics 日历文件，双击即可导入 macOS / iPhone 日历提醒');
      return;
    }

    if (target.id === 'btn-theme') {
      const next = Store.getState().theme === 'dark' ? 'light' : 'dark';
      Store.setTheme(next);
      render();
      return;
    }

    if (target.id === 'btn-backup') {
      openBackupModal();
      return;
    }

    if (target.hasAttribute('data-close-modal')) {
      closeModal();
      return;
    }

    if (target.id === 'modal-export-json') {
      Store.exportJSON();
      showToast('已导出 JSON 备份文件（可导入 iOS App）');
      closeModal();
      return;
    }

    if (target.id === 'modal-import-json') {
      document.getElementById('import-file-input').click();
      return;
    }

    if (target.id === 'modal-reset-all') {
      if (window.confirm('确定清空所有打卡记录、笔记与自定义考务时间吗？此操作不可撤销（建议先导出 JSON 备份）。')) {
        Store.resetAll();
        showToast('已重置全部数据');
        closeModal();
        render();
      }
      return;
    }

    if (target.id === 'btn-browser-notify') {
      checkAndTriggerBrowserNotification();
      return;
    }
  });

  // Change listeners
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'today-time-slider') {
      const mins = Number(el.value);
      ui.forceExpandDeferred = {};
      Store.setTodayTimeOverride(mins);
      showToast(`已微调今日时长为 ${mins} 分钟，计划已灵活重排`);
      render();
      return;
    }

    if (el.dataset.presetSelect) {
      const examId = el.dataset.presetSelect;
      const preset = EXAMS[examId].presets.find((p) => p.id === el.value);
      if (preset) {
        Store.updateSchedule(examId, {
          presetId: preset.id,
          regStart: preset.regStart,
          regEnd: preset.regEnd,
          examDate: preset.examDate
        });
        showToast(`已切换为「${preset.label}」，推荐时长与计划已自动更新`);
        render();
      }
      return;
    }

    if (el.dataset.scheduleField) {
      const [examId, field] = el.dataset.scheduleField.split(':');
      Store.updateSchedule(examId, { [field]: el.value, presetId: 'custom' });
      showToast('已保存自定义日期并重新推算进度');
      render();
      return;
    }

    if (el.dataset.toggleRegistered) {
      const examId = el.dataset.toggleRegistered;
      Store.updateSchedule(examId, { registered: el.checked });
      showToast(el.checked ? '已标记为完成报名/约考' : '已取消完成报名标记');
      render();
      return;
    }

    if (el.dataset.toggleCheck) {
      const [examId, key] = el.dataset.toggleCheck.split(':');
      Store.toggleChecklist(examId, key);
      render();
      return;
    }

    if (el.id === 'import-file-input' && el.files && el.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Store.importJSON(String(reader.result));
          showToast('备份已恢复！');
          closeModal();
          render();
        } catch (err) {
          showToast('恢复失败：' + err.message);
        }
      };
      reader.readAsText(el.files[0]);
      el.value = '';
    }
  });

  // Live input listeners
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'today-time-slider') {
      const readout = document.getElementById('today-time-readout');
      if (readout) readout.textContent = `${el.value} 分钟`;
      return;
    }
    if (el.dataset.noteInput) {
      const [examId, dayStr] = el.dataset.noteInput.split(':');
      Store.updateRecord(examId, Number(dayStr), { note: el.value });
      return;
    }
    if (el.id === 'roadmap-search-input') {
      ui.roadmapSearch = el.value;
      const pos = el.selectionStart;
      render();
      const refreshed = document.getElementById('roadmap-search-input');
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    }
  });

  // 注册离线 Service Worker，显示「✓ 离线备考库已就绪」
  function setupOfflinePWA() {
    const pill = document.getElementById('offline-status-pill');
    if (!('serviceWorker' in navigator)) return;
    const isSecure = window.isSecureContext || location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (!isSecure) return;

    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(() => {
      return navigator.serviceWorker.ready;
    }).then(() => {
      if (pill) {
        pill.textContent = '✓ 离线备考库已就绪';
        pill.classList.remove('hidden');
      }
    }).catch(() => {
      // Ignore registration failure on file:// protocol
    });
  }

  render();
  setupOfflinePWA();
})();
