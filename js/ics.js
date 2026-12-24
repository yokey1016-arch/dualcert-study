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
    const gx = schedules.gaoxiang;
    const ncp = schedules.ncpAai;

    if (gx) {
      if (gx.regStart) {
        events.push(
          this.buildEvent({
            uid: `gx-reg-start-${gx.regStart}`,
            dateStr: gx.regStart,
            summary: '【一年仅一考 · 报名开启】软考高项（信息系统项目管理师）',
            description: `报名窗口：${gx.regStart} ~ ${gx.regEnd || '见各省通知'}\\n官方入口：https://www.ruankao.org.cn/\\n重要：高项一年仅考一次（上半年），错过需等明年！请尽早完成实名认证、上传白底证件照与网上缴费。`,
            alarmDaysBefore: 7
          })
        );
      }
      if (gx.regEnd) {
        events.push(
          this.buildEvent({
            uid: `gx-reg-end-${gx.regEnd}`,
            dateStr: gx.regEnd,
            summary: '【报名截止预警】软考高项报名即将关闭',
            description: '请确认已完成三科报名审核及网上缴费，避免错过今年唯一一次考试！',
            alarmDaysBefore: 3
          })
        );
      }
      if (gx.examDate) {
        events.push(
          this.buildEvent({
            uid: `gx-exam-${gx.examDate}`,
            dateStr: gx.examDate,
            summary: '【考试日】信息系统项目管理师（软考高项三科机考）',
            description: '携带身份证与纸质准考证。综合知识+案例分析+论文三科同日机考，稳住心态，论文紧扣子题目写满2200+字！',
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
      'X-WR-CALNAME:双证备考提醒（软考高项 & NCP-AAI）',
      ...events,
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '双证备考-高项与NCP-AAI提醒.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
