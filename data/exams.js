// 考试元数据与默认考务时间配置（基于 2026-12-24 基准日，面向 2027 考季）
window.EXAM_CONFIG = {
  zhongxiang: {
    id: 'zhongxiang',
    name: '系统集成项目管理工程师',
    shortName: '软考中项',
    badge: '软考中级 · 第3版大纲',
    accent: '#2563EB',
    accentSoft: '#EFF6FF',
    accentBorder: '#BFDBFE',
    format: '机考 · 两科连考 240 分钟（基础知识 + 应用技术案例分析，双科 45 分合格）',
    registrationSite: '中国计算机技术职业资格网（www.ruankao.org.cn）',
    registrationUrl: 'https://www.ruankao.org.cn/',
    registrationNote: '实行属地化管理，各省报名窗口期通常仅 10~20 天，需提前完成实名认证与白底证件照准备。',
    presets: [
      {
        id: '2027-h1',
        label: '2027年上半年批次（推荐）',
        regStart: '2027-03-15',
        regEnd: '2027-04-10',
        examDate: '2027-05-22',
        regLabel: '预计报名窗口（各省错峰）'
      },
      {
        id: '2027-h2',
        label: '2027年下半年批次',
        regStart: '2027-08-18',
        regEnd: '2027-09-15',
        examDate: '2027-11-06',
        regLabel: '预计报名窗口（各省错峰）'
      }
    ],
    defaultSchedule: {
      presetId: '2027-h1',
      regStart: '2027-03-15',
      regEnd: '2027-04-10',
      examDate: '2027-05-22',
      registered: false,
      checklist: {
        realname: false,
        photo: false,
        submit: false,
        fee: false,
        admitCard: false
      }
    },
    checklistItems: [
      { key: 'realname', text: '登录 ruankao.org.cn 完成账号注册与实名认证核验' },
      { key: 'photo', text: '准备白底免冠证件照并通过官方照片验证工具处理' },
      { key: 'submit', text: '在本省报名窗口内提交报考信息并等待审核通过' },
      { key: 'fee', text: '在缴费截止前完成网上缴费（未缴费视为放弃）' },
      { key: 'admitCard', text: '考前一周打印纸质准考证并确认机考批次与考场' }
    ]
  },
  ncpAai: {
    id: 'ncpAai',
    name: 'NCP-AAI · Agentic AI',
    shortName: 'NCP-AAI',
    badge: 'NVIDIA 专业认证 · 英文机考',
    accent: '#059669',
    accentSoft: '#ECFDF5',
    accentBorder: '#A7F3D0',
    format: '在线远程监考 · 60~70 道单选/场景题 · 120 分钟 · 报名费 $200 USD · 有效期 2 年',
    registrationSite: 'NVIDIA Certification / Certiverse 平台',
    registrationUrl: 'https://www.nvidia.com/en-us/learn/certification/',
    registrationNote: '随时可约考（On-Demand）。建议提前 2~3 周在 Certiverse 锁定理想时间段，并与中项冲刺期错峰。',
    presets: [
      {
        id: 'q1-sprint',
        label: '2027年3月中旬拿证（与中项完美错峰 · 推荐）',
        regStart: '2027-02-20',
        regEnd: '2027-03-05',
        examDate: '2027-03-14',
        regLabel: '建议约考窗口（Certiverse）'
      },
      {
        id: 'q2-mid',
        label: '2027年6月中旬拿证（中项考后再冲刺）',
        regStart: '2027-05-28',
        regEnd: '2027-06-08',
        examDate: '2027-06-20',
        regLabel: '建议约考窗口（Certiverse）'
      }
    ],
    defaultSchedule: {
      presetId: 'q1-sprint',
      regStart: '2027-02-20',
      regEnd: '2027-03-05',
      examDate: '2027-03-14',
      registered: false,
      checklist: {
        account: false,
        idDoc: false,
        bookSlot: false,
        sysCheck: false
      }
    },
    checklistItems: [
      { key: 'account', text: '注册并关联 NVIDIA 与 Certiverse 考试账号' },
      { key: 'idDoc', text: '确认有效英文证件（护照或符合监考要求的身份证明）' },
      { key: 'bookSlot', text: '支付 $200 USD 并在 Certiverse 锁定远程监考时段' },
      { key: 'sysCheck', text: '考前 48 小时完成摄像头、麦克风与网络环境检测' }
    ]
  }
};
