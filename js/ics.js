// 生成标准 .ics 日历提醒文件，可直接双击导入 macOS 日历 / iPhone 日历
window.ICSExporter = {
  formatDate(dateStr) {
    return dateStr.replace(/-/g, '');
  },

  nextDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}${mm}${dd}`;
  },

  escapeText(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  },

  buildEvent({ uid, dateStr, summary, description, alarmDaysBefore = 3 }) {
    const dtStart = this.formatDate(dateStr);
    const dtEnd = this.nextDate(dateStr);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    return [
      'BEGIN:VEVENT',
      `UID:${uid}@dualcert-studio`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${this.escapeText(summary)}`,
      `DESCRIPTION:${this.escapeText(description)}`,
      'BEGIN:VALARM',
      `TRIGGER:-P${alarmDaysBefore}D`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${this.escapeText(summary)}`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${this.escapeText('明天：' + summary)}`,
      'END:VALARM',
      'END:VEVENT'
    ].join('\r\n');
  },

  exportAll(schedules) {
    const events = [];
    const zx = schedules.zhongxiang;
    const ncp = schedules.ncpAai;

    if (zx) {
      if (zx.regStart) {
        events.push(
          this.buildEvent({
            uid: `zx-reg-start-${zx.regStart}`,
            dateStr: zx.regStart,
            summary: '【报名开启提醒】软考中项（系统集成项目管理工程师）',
            description: `报名窗口：${zx.regStart} ~ ${zx.regEnd || '见各省通知'}\\n官方入口：https://www.ruankao.org.cn/\\n注意提前核对本省软考办通知并完成实名认证与缴费。`,
            alarmDaysBefore: 7
          })
        );
      }
      if (zx.regEnd) {
        events.push(
          this.buildEvent({
            uid: `zx-reg-end-${zx.regEnd}`,
            dateStr: zx.regEnd,
            summary: '【报名截止预警】软考中项报名即将结束',
            description: '请确认已完成报名审核及网上缴费，避免错过本季考试！',
            alarmDaysBefore: 3
          })
        );
      }
      if (zx.examDate) {
        events.push(
          this.buildEvent({
            uid: `zx-exam-${zx.examDate}`,
            dateStr: zx.examDate,
            summary: '【考试日】系统集成项目管理工程师（软考中项）',
            description: '携带身份证与纸质准考证。两科连考机考 240 分钟，稳住心态，先易后难！',
            alarmDaysBefore: 7
          })
        );
      }
    }

    if (ncp) {
      if (ncp.regStart) {
        events.push(
          this.buildEvent({
            uid: `ncp-reg-start-${ncp.regStart}`,
            dateStr: ncp.regStart,
            summary: '【约考提醒】预约 NCP-AAI Agentic AI 远程监考时段',
            description: `建议在 Certiverse 平台预约考试时段（目标考试日：${ncp.examDate}）。\\n报名费 $200 USD，提前准备好英文有效证件。`,
            alarmDaysBefore: 5
          })
        );
      }
      if (ncp.examDate) {
        events.push(
          this.buildEvent({
            uid: `ncp-exam-${ncp.examDate}`,
            dateStr: ncp.examDate,
            summary: '【考试日】NVIDIA NCP-AAI · Agentic AI 认证考试',
            description: '在线远程监考，60-70 题 / 120 分钟。提前 30 分钟清空桌面并测试摄像头与网络。',
            alarmDaysBefore: 3
          })
        );
      }
    }

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DualCert Studio//Exam Prep Reminders//ZH',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:双证备考提醒（中项 & NCP-AAI）',
      ...events,
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '双证备考-报名与考试提醒.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
