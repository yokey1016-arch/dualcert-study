// 考试元数据与默认考务时间配置（信息系统项目管理师 · 高项第4版 × NCP-AAI）
window.EXAM_CONFIG = {
  gaoxiang: {
    id: 'gaoxiang',
    name: '信息系统项目管理师',
    shortName: '软考高项',
    badge: '软考高级 · 第4版大纲 · 一年一考',
    accent: '#2563EB',
    accentSoft: '#EFF6FF',
    accentBorder: '#BFDBFE',
    format: '机考三科连考（综合知识75题 + 案例分析3大题 + 论文约2500字，三科须同次均 ≥ 45 分）',
    registrationSite: '中国计算机技术职业资格网（www.ruankao.org.cn）',
    registrationUrl: 'https://www.ruankao.org.cn/',
    registrationNote: '重要：软考高项一年仅考 1 次（仅上半年 5 月开考）！各省报名窗口集中在 3 月中旬~4 月中旬，部分省份仅开放约 10 天，错过需再等一整年。',
    presets: [
      {
        id: '2027-h1',
        label: '2027年上半年（一年仅考一次 · 推荐）',
        regStart: '2027-03-15',
        regEnd: '2027-04-10',
        examDate: '2027-05-22',
        regLabel: '预计报名窗口（各省错峰）'
      },
      {
        id: '2028-h1',
        label: '2028年上半年（顺延一年批次）',
        regStart: '2028-03-15',
        regEnd: '2028-04-10',
        examDate: '2028-05-20',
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
      { key: 'realname', text: '登录 ruankao.org.cn 完成账号注册与实名认证核验（高项一年仅一考，切勿拖延）' },
      { key: 'photo', text: '准备白底免冠证件照并通过官方照片验证工具审核' },
      { key: 'submit', text: '在本省 3-4 月报名窗口内提交高级资格报考信息并盯紧审核状态' },
      { key: 'fee', text: '在缴费截止前完成三科网上缴费（未缴费视为放弃）' },
      { key: 'admitCard', text: '考前一周打印纸质准考证并核对机考批次、考场与连考规则' }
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
    registrationNote: '随时可约考（On-Demand）。建议先在 3 月中旬拿下 NCP-AAI，4-5 月全心冲刺高项案例与论文，实现完美错峰！',
    presets: [
      {
        id: 'q1-sprint',
        label: '2027年3月中旬拿证（与高项论文冲刺错峰 · 推荐）',
        regStart: '2027-02-20',
        regEnd: '2027-03-05',
        examDate: '2027-03-14',
        regLabel: '建议约考窗口（Certiverse）'
      },
      {
        id: 'q2-mid',
        label: '2027年6月中旬拿证（高项考后再冲刺）',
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
