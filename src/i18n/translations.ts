import type { FamiliarityLevel, Locale, TransportMode } from '../types';

export interface Translations {
  navExperiment: string;
  navGroup: string;
  navCaseStudy: string;
  heroEyebrow: string;
  heroSubtitle: string;
  heroNote: string;
  selectCity: string;
  selectFamiliarity: string;
  longTermResident: string;
  yes: string;
  no: string;
  primaryTransport: string;
  startExperiment: string;
  landmarksCount: string;
  method1Title: string;
  method1Desc: string;
  method2Title: string;
  method2Desc: string;
  method3Title: string;
  method3Desc: string;
  caseBannerTitle: string;
  caseBannerDesc: string;
  caseBannerBtn: string;
  familiarityLabels: Record<FamiliarityLevel, string>;
  transportLabels: Record<TransportMode, string>;

  // Questionnaire
  quizQuestionPrompt: string;
  quizStraightLineHint: string;
  quizBlindNotice: string;
  quizConfidence: string;
  confidenceLow: string;
  confidenceMed: string;
  confidenceHigh: string;
  quizSubmit: string;
  quizUnknownA: string;
  quizUnknownB: string;
  quizUnknownBoth: string;
  quizNoIdea: string;
  quizGenerateNow: string;
  quizProgressLabel: string;
  quizPhaseConnectivity: string;
  quizPhaseRigidity: string;
  quizPhaseRefinement: string;
  quizInvalidNumber: string;

  // Results
  resultsEyebrow: string;
  resultsTitle: string;
  computingMap: string;
  continueAnswering: string;
  shareReport: string;
  exportPng: string;
  restartNew: string;
  savedAnonymously: string;
  saveToResearch: string;
  kpiScale: string;
  kpiStress: string;
  kpiMAE: string;
  kpiTriangles: string;
  kpiObserved: string;
  scaleExpanded: string;
  scaleCompressed: string;
  scaleBalanced: string;

  // Map comparison
  mapSectionTitle: string;
  mapSectionLead: string;
  modeSideBySide: string;
  modeOverlay: string;
  solverLabel: string;
  solverTopologyBasin: string;
  solverPureStress: string;
  solverWeakPrior: string;
  tpsRaw: string;
  tpsSmooth: string;
  showJacobian: string;
  showMetro: string;
  showWarpGrid: string;
  themeCartographic: string;
  themeMinimal: string;
  legendWater: string;
  legendGreen: string;
  legendCommercial: string;
  legendCampus: string;
  legendIndustrial: string;
  legendMotorway: string;
  showVectors: string;
  showUncertainty: string;
  morphReal: string;
  morphMental: string;
  trueMapTitle: string;
  mentalMapTitle: string;
  sharedScaleBadge: string;
  foldingWarning: string;
  underConstrainedWarning: string;

  // Distance errors
  errorSectionTitle: string;
  errorSectionLead: string;
  scatterTitle: string;
  scatterXAxis: string;
  scatterYAxis: string;
  tablePair: string;
  tableEstimated: string;
  tableTrue: string;
  tableAbsErr: string;
  tableRelErr: string;
  tableMdsRes: string;

  // Consistency
  consistencyTitle: string;
  consistencyLead: string;
  noViolations: string;
  violationExplainer: string;
  embeddabilityTitle: string;
  factorUnderConstrained: string;
  factorNonEuclidean: string;
  factorNumerical: string;
  diagUnderConstrained: string;
  diagNonEuclidean: string;
  diagNumerical: string;
  diagWellEmbedded: string;
  gramSpectrumNote: string;

  // Personal report
  reportTitle: string;
  reportLead: string;
  copiedShareLink: string;

  // Group research
  groupTitle: string;
  groupLead: string;
  groupComparisonLabel: string;
  compAll: string;
  compLocalVsVisitor: string;
  compLongVsShort: string;
  compTransitVsDriving: string;
  compFamiliarity: string;
  aggMethodRaw: string;
  aggMethodAligned: string;
  groupSmallSampleWarning: string;
  groupEmptyState: string;
  groupSessionsCount: string;
  groupAlignedCount: string;
  groupMeanScale: string;
  cohortNames: Record<string, string>;

  // Footer
  footerOsm: string;
  footerPrivacy: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  'zh-CN': {
    navExperiment: '空间实验',
    navGroup: '群体心理地图',
    navCaseStudy: '香港非欧氏案例',
    heroEyebrow: '认知地理学交互实验 · COGNITIVE CARTOGRAPHY',
    heroSubtitle: '如果城市的地图由你的记忆决定，它会是什么样子？',
    heroNote:
      '这不是一场地理知识考试，不存在正确或错误。你的直觉估计与偏差本身，就是重建心理空间的原始观测数据。',
    selectCity: '01 · 选择实验城市',
    selectFamiliarity: '02 · 你对这座城市的熟悉程度',
    longTermResident: '是否曾在此长期居住（超过 1 年）',
    yes: '曾长期居住',
    no: '未长期居住',
    primaryTransport: '日常主要出行方式',
    startExperiment: '进入盲测实验',
    landmarksCount: '个地标',
    method1Title: '隐藏地图盲测',
    method1Desc: '测试期间完全隐藏地图、真实坐标与参考距离，通过自适应图采样仅需 20–35 题即可约束整座城市。',
    method2Title: '无缩放度量重建',
    method2Desc: '基于多起点加权 Metric MDS 与刚性 Procrustes 对齐，严格禁止缩放，完整保留你对城市整体尺度的感知偏差。',
    method3Title: '薄板样条地图形变',
    method3Desc: '对真实 OpenStreetMap 矢量海岸线、道路、铁路与公园进行线段细分与 TPS 形变，并检查局部 Jacobian 折叠。',
    caseBannerTitle: '预设实验案例：香港非度量空间测试集（旺角 / 中环 / 太古 / 尖沙咀）',
    caseBannerDesc:
      '直接通过真实数值优化引擎运行违反三角不等式（2 + 4 < 7 km）的 6 条距离观测，查看二维近似布局、残差与几何矛盾。',
    caseBannerBtn: '运行香港案例',
    familiarityLabels: {
      visitor: '初访 / 游客',
      occasional: '偶尔到访',
      familiar: '较为熟悉',
      local: '本地居民',
    },
    transportLabels: {
      transit: '公共交通',
      driving: '驾车 / 出租',
      walking_cycling: '步行 / 骑行',
      mixed: '混合出行',
    },

    quizQuestionPrompt: '你认为这两个地点之间的直线距离大约是多少公里？',
    quizStraightLineHint: '请凭直觉估计两点间的直线距离（支持小数，如 2.5）。测试中不显示地图与参考答案。',
    quizBlindNotice: '盲测模式 · 地图与真实距离已隐藏',
    quizConfidence: '主观把握程度',
    confidenceLow: '很不确定',
    confidenceMed: '大致感觉',
    confidenceHigh: '比较笃定',
    quizSubmit: '下一题',
    quizUnknownA: '不认识',
    quizUnknownB: '不认识',
    quizUnknownBoth: '两个都不认识',
    quizNoIdea: '完全没概念',
    quizGenerateNow: '提前生成心理地图',
    quizProgressLabel: '已回答有效距离',
    quizPhaseConnectivity: '阶段 1/3 · 建立全城连通图',
    quizPhaseRigidity: '阶段 2/3 · 增强二维三角约束',
    quizPhaseRefinement: '阶段 3/3 · 降低高不确定性区域误差',
    quizInvalidNumber: '请输入大于 0 的数字（单位：公里）',

    resultsEyebrow: '心理空间重建报告',
    resultsTitle: '真实地图与你的心理地图',
    computingMap: '正在 Web Worker 中执行多起点 Metric MDS 优化与 TPS 矢量地图形变…',
    continueAnswering: '继续补充题目以提升精度',
    shareReport: '复制分享摘要',
    exportPng: '导出对比图 (PNG)',
    restartNew: '重新测试',
    savedAnonymously: '已匿名计入群体研究数据库',
    saveToResearch: '匿名贡献到群体研究',
    kpiScale: '整体尺度偏差',
    kpiStress: 'Kruskal Stress-1',
    kpiMAE: '平均绝对误差',
    kpiTriangles: '三角不等式违背',
    kpiObserved: '已观测边 / 地标',
    scaleExpanded: '偏大',
    scaleCompressed: '偏小',
    scaleBalanced: '接近现实',

    mapSectionTitle: '01 · 真实地图与心理地图形变对比',
    mapSectionLead:
      '两张地图严格锁定相同的公里地理比例尺，绝不各自自动缩放填满画布，以如实呈现你对城市整体大小的放大或压缩。拖动滑块观察真实地图如何连续形变为你的心理地图。',
    modeSideBySide: '并排对比',
    modeOverlay: '叠加对比',
    solverLabel: 'MDS 求解模式',
    solverTopologyBasin: '不翻折盆地 (α=0)',
    solverPureStress: '纯距离最低 Stress',
    solverWeakPrior: '弱方位先验 (α=0.015)',
    tpsRaw: '原始 TPS 形变',
    tpsSmooth: '正则平滑版',
    showJacobian: 'Jacobian 拉伸/折叠场',
    showMetro: '彩色地铁线路',
    showWarpGrid: '空间形变网格',
    themeCartographic: '地物着色',
    themeMinimal: '极简线稿',
    legendWater: '海域 / 河湖',
    legendGreen: '公园 / 山林',
    legendCommercial: '商业核心',
    legendCampus: '高校文教',
    legendIndustrial: '机场 / 工业',
    legendMotorway: '高速 / 环路',
    showVectors: '位移矢量',
    showUncertainty: '不确定性圆环',
    morphReal: '0% 真实地理',
    morphMental: '100% 心理地图',
    trueMapTitle: '真实地理空间（OpenStreetMap）',
    mentalMapTitle: '重建心理空间（TPS 形变）',
    sharedScaleBadge: '锁定相同公里比例尺 · 禁止对齐缩放',
    foldingWarning:
      '局部 Jacobian 检测到地图折叠（det(J) < 0），说明心理距离在局部存在严重自交或方向翻转。以下如实保留原始形变误差，你也可切换至「正则平滑版」对比。',
    underConstrainedWarning:
      '当前观测图尚未达到二维刚性约束条件（存在未覆盖地标、低度节点或桥边）。图中虚线圆环标注了不确定性较高的区域，建议继续回答更多问题以收紧约束。',

    errorSectionTitle: '02 · 距离误差与尺度偏差',
    errorSectionLead: '对比每一对地标的主观估计距离、真实直线距离、相对误差以及二维 MDS 拟合残差。',
    scatterTitle: '心理估计距离 vs 真实直线距离',
    scatterXAxis: '真实直线距离 (km)',
    scatterYAxis: '心理估计距离 (km)',
    tablePair: '地标对',
    tableEstimated: '估计 (km)',
    tableTrue: '真实 (km)',
    tableAbsErr: '绝对误差',
    tableRelErr: '相对误差',
    tableMdsRes: 'MDS 拟合残差',

    consistencyTitle: '03 · 空间一致性与二维欧氏可嵌入性分析',
    consistencyLead:
      '心理距离往往不是合法的欧氏度量空间。我们枚举所有完整观测的三角形，检验三角不等式违背，并区分观测不足、非欧氏几何与数值误差。',
    noViolations: '在当前已完整观测的三角形中，未发现三角不等式违背。',
    violationExplainer:
      '在欧氏平面上，任意两点间的直线距离必须小于或等于经由第三点的折线之和（a + b ≥ c）。当心理距离违背此不等式时，三条线段在平面上无法闭合，MDS 只能寻找最小二乘意义下的折衷布局并留下不可消除的几何残差。',
    embeddabilityTitle: '残差来源归因诊断',
    factorUnderConstrained: '观测稀疏 / 约束不足',
    factorNonEuclidean: '非欧氏 / 非度量矛盾',
    factorNumerical: '数值优化不稳定度',
    diagUnderConstrained: '主要限制：观测图稀疏或存在自由铰链，几何自由度尚未完全锁定。',
    diagNonEuclidean: '主要特征：距离数据存在显著非欧氏性或三角不等式矛盾，无法无误差嵌入二维平面。',
    diagNumerical: '主要特征：多起点优化存在局部最优分歧，建议增加交叉观测边。',
    diagWellEmbedded: '主要特征：观测约束充分且高度契合二维欧氏平面几何。',
    gramSpectrumNote: '中心化 Gram 矩阵特征值分析',

    reportTitle: '04 · 个人认知地理报告',
    reportLead: '基于本次实测数据自动生成的统计描述；数据不足的维度不会给出确定性结论。',
    copiedShareLink: '已复制实验报告摘要到剪贴板',

    groupTitle: '群体心理地图研究',
    groupLead:
      '汇聚匿名参与者的空间距离估计，分别展示「原始距离聚合后重建」与「个体地图刚性对齐后聚合」两种群体心理空间。',
    groupComparisonLabel: '分组对比维度',
    compAll: '全部样本',
    compLocalVsVisitor: '本地居民 vs 游客',
    compLongVsShort: '长期居民 vs 短期访客',
    compTransitVsDriving: '公共交通 vs 驾车',
    compFamiliarity: '按熟悉程度分层',
    aggMethodRaw: '原始距离中位数聚合',
    aggMethodAligned: '个体地图对齐后聚合',
    groupSmallSampleWarning:
      '统计谨慎提示：当前分组样本量较小（N < 15），以下结果仅反映已有参与者的探索性分布，不具备城市总体统计代表性。',
    groupEmptyState: '该城市或分组暂无匿名实验数据。完成一次盲测并匿名提交后，你的数据将实时出现在此处。',
    groupSessionsCount: '参与会话数 (N)',
    groupAlignedCount: '可对齐个体数',
    groupMeanScale: '个体平均尺度',
    cohortNames: {
      all: '全部样本',
      local: '本地居民',
      visitor: '游客 / 初访者',
      longTerm: '曾长期居住',
      shortTerm: '未长期居住',
      transit: '公共交通使用者',
      driving: '驾车出行者',
      familiar: '较为熟悉',
      occasional: '偶尔到访',
    },

    footerOsm: '底图矢量地理数据来源：© OpenStreetMap contributors (ODbL 1.0)。所有坐标与算法均在本地实时计算。',
    footerPrivacy: '仅记录匿名会话 ID、距离估计、耗时与主观置信度，不收集任何个人身份信息。',
  },

  'zh-HK': {
    navExperiment: '空間實驗',
    navGroup: '群體心理地圖',
    navCaseStudy: '香港非歐氏案例',
    heroEyebrow: '認知地理學互動實驗 · COGNITIVE CARTOGRAPHY',
    heroSubtitle: '如果城市的地圖由你的記憶決定，它會是什麼樣子？',
    heroNote:
      '這並非地理知識測驗，沒有對錯之分。你的主觀距離估計與認知偏差本身，就是重建心理空間的原始實驗數據。',
    selectCity: '01 · 選擇實驗城市',
    selectFamiliarity: '02 · 你對這座城市的熟悉程度',
    longTermResident: '是否曾在此長期居住（超過 1 年）',
    yes: '曾長期居住',
    no: '未長期居住',
    primaryTransport: '日常主要交通方式',
    startExperiment: '進入盲測實驗',
    landmarksCount: '個地標',
    method1Title: '隱藏地圖盲測',
    method1Desc: '測試期間完全隱藏地圖、真實座標與參考距離，透過自適應圖採樣僅需 20–35 題即可約束整座城市。',
    method2Title: '無縮放度量重建',
    method2Desc: '以多起點加權 Metric MDS 與剛性 Procrustes 對齊求解，嚴格禁止縮放，保留你對城市整體尺度的偏差。',
    method3Title: '薄板樣條地圖形變',
    method3Desc: '對真實 OpenStreetMap 矢量海岸線、道路、鐵路與公園進行線段細分與 TPS 形變，並檢查局部 Jacobian 折疊。',
    caseBannerTitle: '預設實驗案例：香港非度量空間測試集（旺角 / 中環 / 太古 / 尖沙咀）',
    caseBannerDesc:
      '直接透過真實數值優化引擎運行違反三角不等式（2 + 4 < 7 km）的 6 條距離觀測，檢視二維近似佈局、殘差與幾何矛盾。',
    caseBannerBtn: '運行香港案例',
    familiarityLabels: {
      visitor: '初訪 / 旅客',
      occasional: '偶爾到訪',
      familiar: '較為熟悉',
      local: '本地居民',
    },
    transportLabels: {
      transit: '公共交通',
      driving: '駕車 / 的士',
      walking_cycling: '步行 / 單車',
      mixed: '混合出行',
    },

    quizQuestionPrompt: '你認為這兩個地點之間的直線距離大約是多少公里？',
    quizStraightLineHint: '請憑直覺估計兩點間的直線距離（支援小數，例如 2.5）。測試中不會顯示地圖與參考答案。',
    quizBlindNotice: '盲測模式 · 地圖與真實距離已隱藏',
    quizConfidence: '主觀把握程度',
    confidenceLow: '很不確定',
    confidenceMed: '大致感覺',
    confidenceHigh: '比較篤定',
    quizSubmit: '下一題',
    quizUnknownA: '不認識',
    quizUnknownB: '不認識',
    quizUnknownBoth: '兩個都不認識',
    quizNoIdea: '完全沒概念',
    quizGenerateNow: '提前生成心理地圖',
    quizProgressLabel: '已回答有效距離',
    quizPhaseConnectivity: '階段 1/3 · 建立全城連通圖',
    quizPhaseRigidity: '階段 2/3 · 增強二維三角約束',
    quizPhaseRefinement: '階段 3/3 · 降低高不確定性區域誤差',
    quizInvalidNumber: '請輸入大於 0 的數字（單位：公里）',

    resultsEyebrow: '心理空間重建報告',
    resultsTitle: '真實地圖與你的心理地圖',
    computingMap: '正在 Web Worker 中執行多起點 Metric MDS 優化與 TPS 矢量地圖形變…',
    continueAnswering: '繼續補充題目以提升精度',
    shareReport: '複製分享摘要',
    exportPng: '匯出對比圖 (PNG)',
    restartNew: '重新測試',
    savedAnonymously: '已匿名計入群體研究資料庫',
    saveToResearch: '匿名貢獻至群體研究',
    kpiScale: '整體尺度偏差',
    kpiStress: 'Kruskal Stress-1',
    kpiMAE: '平均絕對誤差',
    kpiTriangles: '三角不等式違背',
    kpiObserved: '已觀測邊 / 地標',
    scaleExpanded: '偏大',
    scaleCompressed: '偏小',
    scaleBalanced: '接近現實',

    mapSectionTitle: '01 · 真實地圖與心理地圖形變對比',
    mapSectionLead:
      '兩張地圖嚴格鎖定相同的公里地理比例尺，絕不各自自動縮放填滿畫布，以如實呈現你對城市整體大小的放大或壓縮。拖動滑桿觀察真實地圖連續形變為心理地圖。',
    modeSideBySide: '並排對比',
    modeOverlay: '疊加對比',
    solverLabel: 'MDS 求解模式',
    solverTopologyBasin: '不折疊盆地 (α=0)',
    solverPureStress: '純距離最低 Stress',
    solverWeakPrior: '弱方位先驗 (α=0.015)',
    tpsRaw: '原始 TPS 形變',
    tpsSmooth: '正則平滑版',
    showJacobian: 'Jacobian 拉伸/折疊場',
    showMetro: '彩色地鐵路線',
    showWarpGrid: '空間形變網格',
    themeCartographic: '地物著色',
    themeMinimal: '極簡線稿',
    legendWater: '海域 / 河湖',
    legendGreen: '公園 / 山林',
    legendCommercial: '商業核心',
    legendCampus: '高校文教',
    legendIndustrial: '機場 / 工業',
    legendMotorway: '高速 / 幹道',
    showVectors: '位移矢量',
    showUncertainty: '不確定性圓環',
    morphReal: '0% 真實地理',
    morphMental: '100% 心理地圖',
    trueMapTitle: '真實地理空間（OpenStreetMap）',
    mentalMapTitle: '重建心理空間（TPS 形變）',
    sharedScaleBadge: '鎖定相同公里比例尺 · 禁止對齊縮放',
    foldingWarning:
      '局部 Jacobian 檢測到地圖折疊（det(J) < 0），說明心理距離在局部存在嚴重自交或方向翻轉。以下如實保留原始形變誤差，你亦可切換至「正則平滑版」對比。',
    underConstrainedWarning:
      '目前觀測圖尚未達到二維剛性約束條件（存在未覆蓋地標、低度節點或橋邊）。圖中虛線圓環標註了不確定性較高的區域，建議繼續回答更多問題以收緊約束。',

    errorSectionTitle: '02 · 距離誤差與尺度偏差',
    errorSectionLead: '對比每一對地標的主觀估計距離、真實直線距離、相對誤差以及二維 MDS 擬合殘差。',
    scatterTitle: '心理估計距離 vs 真實直線距離',
    scatterXAxis: '真實直線距離 (km)',
    scatterYAxis: '心理估計距離 (km)',
    tablePair: '地標對',
    tableEstimated: '估計 (km)',
    tableTrue: '真實 (km)',
    tableAbsErr: '絕對誤差',
    tableRelErr: '相對誤差',
    tableMdsRes: 'MDS 擬合殘差',

    consistencyTitle: '03 · 空間一致性與二維歐氏可嵌入性分析',
    consistencyLead:
      '心理距離往往不是合法的歐氏度量空間。我們枚舉所有完整觀測的三角形，檢驗三角不等式違背，並區分觀測不足、非歐氏幾何與數值誤差。',
    noViolations: '在目前已完整觀測的三角形中，未發現三角不等式違背。',
    violationExplainer:
      '在歐氏平面上，任意兩點間的直線距離必須小於或等於經由第三點的折線之和（a + b ≥ c）。當心理距離違背此不等式時，三條線段無法閉合，MDS 只能尋找最小二乘意義下的折衷佈局並留下不可消除的幾何殘差。',
    embeddabilityTitle: '殘差來源歸因診斷',
    factorUnderConstrained: '觀測稀疏 / 約束不足',
    factorNonEuclidean: '非歐氏 / 非度量矛盾',
    factorNumerical: '數值優化不穩定度',
    diagUnderConstrained: '主要限制：觀測圖稀疏或存在自由鉸鏈，幾何自由度尚未完全鎖定。',
    diagNonEuclidean: '主要特徵：距離數據存在顯著非歐氏性或三角不等式矛盾，無法無誤差嵌入二維平面。',
    diagNumerical: '主要特徵：多起點優化存在局部最優分歧，建議增加交叉觀測邊。',
    diagWellEmbedded: '主要特徵：觀測約束充分且高度契合二維歐氏平面幾何。',
    gramSpectrumNote: '中心化 Gram 矩陣特徵值分析',

    reportTitle: '04 · 個人認知地理報告',
    reportLead: '基於本次實測數據自動生成的統計描述；數據不足的維度不會給出確定性結論。',
    copiedShareLink: '已複製實驗報告摘要至剪貼簿',

    groupTitle: '群體心理地圖研究',
    groupLead:
      '匯聚匿名參與者的空間距離估計，分別展示「原始距離聚合後重建」與「個體地圖剛性對齊後聚合」兩種群體心理空間。',
    groupComparisonLabel: '分組對比維度',
    compAll: '全部樣本',
    compLocalVsVisitor: '本地居民 vs 旅客',
    compLongVsShort: '長期居民 vs 短期訪客',
    compTransitVsDriving: '公共交通 vs 駕車',
    compFamiliarity: '按熟悉程度分層',
    aggMethodRaw: '原始距離中位數聚合',
    aggMethodAligned: '個體地圖對齊後聚合',
    groupSmallSampleWarning:
      '統計謹慎提示：目前分組樣本量較小（N < 15），以下結果僅反映已有參與者的探索性分佈，不具備城市總體統計代表性。',
    groupEmptyState: '該城市或分組暫無匿名實驗數據。完成一次盲測並匿名提交後，你的數據將實時出現在此處。',
    groupSessionsCount: '參與會話數 (N)',
    groupAlignedCount: '可對齊個體數',
    groupMeanScale: '個體平均尺度',
    cohortNames: {
      all: '全部樣本',
      local: '本地居民',
      visitor: '旅客 / 初訪者',
      longTerm: '曾長期居住',
      shortTerm: '未長期居住',
      transit: '公共交通使用者',
      driving: '駕車出行者',
      familiar: '較為熟悉',
      occasional: '偶爾到訪',
    },

    footerOsm: '底圖矢量地理數據來源：© OpenStreetMap contributors (ODbL 1.0)。所有座標與演算法均於本地即時計算。',
    footerPrivacy: '僅記錄匿名會話 ID、距離估計、耗時與主觀置信度，不收集任何個人身份資訊。',
  },

  en: {
    navExperiment: 'Experiment',
    navGroup: 'Collective Maps',
    navCaseStudy: 'HK Non-Metric Case',
    heroEyebrow: 'INTERACTIVE COGNITIVE CARTOGRAPHY EXPERIMENT',
    heroSubtitle: 'If a city map were drawn purely from your memory, what would it look like?',
    heroNote:
      'This is not a geography quiz—there are no right or wrong scores. Your subjective distance distortions are the exact data used to reconstruct your cognitive space.',
    selectCity: '01 · Select a City',
    selectFamiliarity: '02 · How well do you know this city?',
    longTermResident: 'Have you lived here long-term (> 1 year)?',
    yes: 'Long-term resident',
    no: 'Not long-term',
    primaryTransport: 'Primary mode of getting around',
    startExperiment: 'Begin Blind Distance Test',
    landmarksCount: 'landmarks',
    method1Title: 'Map-Free Elicitation',
    method1Desc:
      'Maps, coordinates, and real distances remain hidden throughout. Adaptive graph sampling constrains the city in 20–35 pairwise questions.',
    method2Title: 'Unscaled Metric MDS',
    method2Desc:
      'Multi-start weighted SMACOF plus rigid orthogonal Procrustes alignment without scaling preserves your global sense of city size.',
    method3Title: 'Thin Plate Spline Warping',
    method3Desc:
      'Real OpenStreetMap coastlines, rivers, roads, railways, and parks are subdivided and warped with analytic Jacobian fold detection.',
    caseBannerTitle: 'Reproducible Case Study: Hong Kong Non-Metric Set (Mong Kok / Central / Taikoo / TST)',
    caseBannerDesc:
      'Run the live numerical solver on 6 distance estimates that violate the triangle inequality (2 + 4 < 7 km) to inspect residuals and geometric tension.',
    caseBannerBtn: 'Run Hong Kong Case',
    familiarityLabels: {
      visitor: 'Visitor',
      occasional: 'Occasional',
      familiar: 'Familiar',
      local: 'Local',
    },
    transportLabels: {
      transit: 'Public Transit',
      driving: 'Driving / Taxi',
      walking_cycling: 'Walk / Cycle',
      mixed: 'Mixed',
    },

    quizQuestionPrompt: 'How far apart are these two places in a straight line (km)?',
    quizStraightLineHint:
      'Estimate straight-line ("as the crow flies") distance in kilometers. Decimals welcome (e.g., 2.5). Maps stay hidden.',
    quizBlindNotice: 'Blind Test · Map & true distances hidden',
    quizConfidence: 'Confidence',
    confidenceLow: 'Guessing',
    confidenceMed: 'Rough sense',
    confidenceHigh: 'Fairly sure',
    quizSubmit: 'Next Pair',
    quizUnknownA: "Don't know",
    quizUnknownB: "Don't know",
    quizUnknownBoth: "Don't know either",
    quizNoIdea: 'No idea',
    quizGenerateNow: 'Reconstruct Map Now',
    quizProgressLabel: 'Valid distances answered',
    quizPhaseConnectivity: 'Phase 1/3 · Connecting all landmarks',
    quizPhaseRigidity: 'Phase 2/3 · Building 2D triangulation',
    quizPhaseRefinement: 'Phase 3/3 · Reducing local uncertainty',
    quizInvalidNumber: 'Please enter a positive number in kilometers',

    resultsEyebrow: 'COGNITIVE CARTOGRAPHY REPORT',
    resultsTitle: 'Reality vs. Your Mental Map',
    computingMap: 'Running multi-start Metric MDS and Thin Plate Spline vector warping in a Web Worker…',
    continueAnswering: 'Answer More Pairs to Refine',
    shareReport: 'Copy Report Summary',
    exportPng: 'Export Comparison (PNG)',
    restartNew: 'Start Over',
    savedAnonymously: 'Saved anonymously to collective dataset',
    saveToResearch: 'Contribute Anonymously',
    kpiScale: 'Global Scale Bias',
    kpiStress: 'Kruskal Stress-1',
    kpiMAE: 'Mean Abs. Error',
    kpiTriangles: 'Triangle Violations',
    kpiObserved: 'Observed Pairs / Nodes',
    scaleExpanded: 'larger',
    scaleCompressed: 'smaller',
    scaleBalanced: 'near reality',

    mapSectionTitle: '01 · Real Geography vs. Warped Mental Map',
    mapSectionLead:
      'Both maps strictly share the exact same kilometer scale—neither is auto-zoomed to fill its frame—so overall expansion or compression remains visible. Scrub the slider to morph reality into your mental space.',
    modeSideBySide: 'Side by Side',
    modeOverlay: 'Overlay',
    solverLabel: 'MDS Solver',
    solverTopologyBasin: 'Unfolded Basin (α=0)',
    solverPureStress: 'Pure Min Stress',
    solverWeakPrior: 'Weak Orientation Prior',
    tpsRaw: 'Raw TPS Warp',
    tpsSmooth: 'Regularized Smooth',
    showJacobian: 'Jacobian Stretch / Fold',
    showMetro: 'Metro Lines',
    showWarpGrid: 'Warp Grid',
    themeCartographic: 'Landcover Fill',
    themeMinimal: 'Minimal Linework',
    legendWater: 'Sea / Water',
    legendGreen: 'Parks / Woods',
    legendCommercial: 'Commercial',
    legendCampus: 'Campus',
    legendIndustrial: 'Airport / Industrial',
    legendMotorway: 'Expressway',
    showVectors: 'Displacement Vectors',
    showUncertainty: 'Uncertainty Halos',
    morphReal: '0% Reality',
    morphMental: '100% Mental Map',
    trueMapTitle: 'True Geography (OpenStreetMap)',
    mentalMapTitle: 'Reconstructed Mental Space (TPS Warp)',
    sharedScaleBadge: 'Locked 1:1 km scale · No alignment scaling',
    foldingWarning:
      'Local Jacobian analysis detected map folding (det(J) < 0), indicating orientation inversion or self-intersection in your cognitive distances. Raw distortion is shown honestly; toggle "Regularized Smooth" to compare.',
    underConstrainedWarning:
      'Your observation graph is not yet generically 2D-rigid (unobserved landmarks, degree < 2 nodes, or bridge edges remain). Dashed halos highlight higher-uncertainty regions—answer more pairs to tighten constraints.',

    errorSectionTitle: '02 · Distance Errors & Scale Distortion',
    errorSectionLead:
      'Compare every estimated distance against true straight-line distance, relative error, and 2D MDS fitting residual.',
    scatterTitle: 'Estimated Mental Distance vs. True Distance',
    scatterXAxis: 'True Straight-Line Distance (km)',
    scatterYAxis: 'Estimated Distance (km)',
    tablePair: 'Landmark Pair',
    tableEstimated: 'Est. (km)',
    tableTrue: 'True (km)',
    tableAbsErr: 'Abs. Err',
    tableRelErr: 'Rel. Err',
    tableMdsRes: 'MDS Residual',

    consistencyTitle: '03 · Spatial Consistency & 2D Euclidean Embeddability',
    consistencyLead:
      'Mental distances need not form a valid metric space. We inspect every fully observed triangle for inequality violations and separate sparsity, non-Euclidean geometry, and numerical error.',
    noViolations: 'No triangle inequality violations detected among fully observed triangles.',
    violationExplainer:
      'In a Euclidean plane, the straight path between two points cannot exceed the sum of two legs through a third point (a + b ≥ c). When subjective estimates violate this, the triangle cannot close flat; MDS computes a least-squares compromise with irreducible geometric stress.',
    embeddabilityTitle: 'Error Source Attribution',
    factorUnderConstrained: 'Sparse / Under-Constrained Graph',
    factorNonEuclidean: 'Non-Euclidean / Non-Metric Tension',
    factorNumerical: 'Numerical Multi-Start Spread',
    diagUnderConstrained:
      'Primary factor: Observation graph is still sparse or contains hinge freedoms not yet locked in 2D.',
    diagNonEuclidean:
      'Primary factor: Subjective distances exhibit genuine non-Euclidean curvature or triangle inequality contradictions.',
    diagNumerical:
      'Primary factor: Multi-start optimization showed local-minimum variance; adding cross-links stabilizes the layout.',
    diagWellEmbedded:
      'Primary factor: Observations are well-constrained and closely embeddable in a 2D Euclidean plane.',
    gramSpectrumNote: 'Centered Gram Matrix Eigenvalue Spectrum',

    reportTitle: '04 · Personal Cognitive Summary',
    reportLead:
      'Deterministic findings computed directly from your measurements; claims are withheld where sample coverage is insufficient.',
    copiedShareLink: 'Experiment summary copied to clipboard',

    groupTitle: 'Collective Mental Maps',
    groupLead:
      'Aggregate anonymous participant estimates across cohorts, comparing raw pairwise distance aggregation against Procrustes-aligned individual map aggregation.',
    groupComparisonLabel: 'Cohort Comparison',
    compAll: 'All Participants',
    compLocalVsVisitor: 'Locals vs. Visitors',
    compLongVsShort: 'Long-Term vs. Short-Term',
    compTransitVsDriving: 'Transit vs. Driving',
    compFamiliarity: 'By Familiarity Level',
    aggMethodRaw: 'Raw Median Distances → MDS',
    aggMethodAligned: 'Aligned Individual Maps → Mean',
    groupSmallSampleWarning:
      'Statistical caution: Sample size is small (N < 15). These patterns are exploratory summaries of existing responses and must not be interpreted as representative population estimates.',
    groupEmptyState:
      'No anonymous sessions recorded yet for this city or cohort. Complete an experiment and contribute anonymously to populate live group data.',
    groupSessionsCount: 'Sessions (N)',
    groupAlignedCount: 'Aligned Individuals',
    groupMeanScale: 'Mean Individual Scale',
    cohortNames: {
      all: 'All Responses',
      local: 'Locals',
      visitor: 'Visitors',
      longTerm: 'Long-Term Residents',
      shortTerm: 'Short-Term / Non-Residents',
      transit: 'Public Transit Users',
      driving: 'Drivers / Taxi',
      familiar: 'Familiar',
      occasional: 'Occasional Visitors',
    },

    footerOsm:
      'Vector basemap geometry: © OpenStreetMap contributors (ODbL 1.0). All optimization and TPS warping runs locally.',
    footerPrivacy:
      'Stores only anonymous session IDs, distance estimates, response times, and subjective confidence.',
  },

  ja: {
    navExperiment: '空間実験',
    navGroup: '集団メンタルマップ',
    navCaseStudy: '香港・非ユークリッド事例',
    heroEyebrow: '認知地理学インタラクティブ実験 · COGNITIVE CARTOGRAPHY',
    heroSubtitle: 'もし都市の地図があなたの記憶だけで描かれたら、どんな姿になるでしょう？',
    heroNote:
      'これは地理テストではありません。正解や点数はなく、あなたの主観的な距離感の歪みそのものが認知空間を復元する実験データです。',
    selectCity: '01 · 都市を選択',
    selectFamiliarity: '02 · この都市への馴染み度',
    longTermResident: '長期滞在・居住経験（1年以上）',
    yes: 'あり',
    no: 'なし',
    primaryTransport: '主な移動手段',
    startExperiment: 'ブラインド距離実験を開始',
    landmarksCount: 'ランドマーク',
    method1Title: '地図非表示の直感計測',
    method1Desc:
      '回答中は地図・座標・実際の距離を完全に隠します。適応的グラフサンプリングにより20〜35問で都市全体を拘束します。',
    method2Title: 'スケール非正規化 MDS',
    method2Desc:
      '多初期値重み付き Metric MDS と剛体 Procrustes 整列（拡大縮小なし）により、都市全体の大きさの認識バイアスを保存します。',
    method3Title: '薄板スプライン地図変形',
    method3Desc:
      'OpenStreetMap の海岸線・河川・道路・鉄道・公園を細分化して TPS 変形し、局所ヤコビアン行列式で折り返しを検出します。',
    caseBannerTitle: '再現検証ケース：香港・非距離空間データ（旺角 / 中環 / 太古 / 尖沙咀）',
    caseBannerDesc:
      '三角不等式（2 + 4 < 7 km）に違反する6組の距離データを数値最適化エンジンで直接解き、残差と幾何学的矛盾を確認します。',
    caseBannerBtn: '香港ケースを実行',
    familiarityLabels: {
      visitor: '観光客・初訪',
      occasional: '時々訪れる',
      familiar: 'よく知っている',
      local: '地元住民',
    },
    transportLabels: {
      transit: '公共交通',
      driving: '車・タクシー',
      walking_cycling: '徒歩・自転車',
      mixed: '複合',
    },

    quizQuestionPrompt: 'この2地点の直線距離はおおよそ何キロメートルだと思いますか？',
    quizStraightLineHint: '直感で直線距離を km 単位で入力してください（小数可、例：2.5）。地図は非表示です。',
    quizBlindNotice: 'ブラインド測定中 · 地図と実距離は非表示',
    quizConfidence: '確信度',
    confidenceLow: '勘・不確か',
    confidenceMed: 'おおよそ',
    confidenceHigh: 'かなり確か',
    quizSubmit: '次のペアへ',
    quizUnknownA: '知らない',
    quizUnknownB: '知らない',
    quizUnknownBoth: '両方知らない',
    quizNoIdea: '全く見当がつかない',
    quizGenerateNow: 'ここまでのデータで地図を生成',
    quizProgressLabel: '有効な回答数',
    quizPhaseConnectivity: 'フェーズ 1/3 · 全地点の連結グラフ構築',
    quizPhaseRigidity: 'フェーズ 2/3 · 2次元三角測量の強化',
    quizPhaseRefinement: 'フェーズ 3/3 · 不確実性の高い領域の精密化',
    quizInvalidNumber: '0 より大きい数値を入力してください（km）',

    resultsEyebrow: '認知地図・空間復元レポート',
    resultsTitle: '現実の地図とあなたのメンタルマップ',
    computingMap: 'Web Worker で多初期値 Metric MDS と TPS ベクター地図変形を計算中…',
    continueAnswering: 'さらに回答して精度を高める',
    shareReport: '要約をコピー',
    exportPng: '比較画像を保存 (PNG)',
    restartNew: '最初からやり直す',
    savedAnonymously: '匿名研究データとして保存済み',
    saveToResearch: '匿名で集団研究に提供',
    kpiScale: '全体スケール比',
    kpiStress: 'Kruskal Stress-1',
    kpiMAE: '平均絶対誤差',
    kpiTriangles: '三角不等式違反',
    kpiObserved: '観測ペア / 地点',
    scaleExpanded: '過大評価',
    scaleCompressed: '過小評価',
    scaleBalanced: '現実と同等',

    mapSectionTitle: '01 · 現実の地図と心理地図の変形比較',
    mapSectionLead:
      '2つの地図は完全に同一の km 縮尺に固定されており、自動ズームを行いません。都市全体の拡大・縮小バイアスをそのまま観察できます。スライダーで 0%〜100% の連続変形を確認してください。',
    modeSideBySide: '並べて比較',
    modeOverlay: '重ねて比較',
    solverLabel: 'MDS 求解モード',
    solverTopologyBasin: '非折り返し盆地 (α=0)',
    solverPureStress: '純距離最小 Stress',
    solverWeakPrior: '弱方位事前項 (α=0.015)',
    tpsRaw: '生の TPS 変形',
    tpsSmooth: '正則化スムージング',
    showJacobian: 'ヤコビアン伸縮・折り返し',
    showMetro: '地下鉄路線カラー',
    showWarpGrid: '変形グリッド',
    themeCartographic: '地形カラー',
    themeMinimal: '線画ミニマル',
    legendWater: '海・河川',
    legendGreen: '公園・森林',
    legendCommercial: '商業地区',
    legendCampus: '大学・文教',
    legendIndustrial: '空港・工業',
    legendMotorway: '高速道路',
    showVectors: '変位ベクトル',
    showUncertainty: '不確実性リング',
    morphReal: '0% 現実の地図',
    morphMental: '100% 心理地図',
    trueMapTitle: '現実の地理空間（OpenStreetMap）',
    mentalMapTitle: '復元された心理空間（TPS 変形）',
    sharedScaleBadge: '同一 km 縮尺固定 · 整列時スケーリング禁止',
    foldingWarning:
      '局所ヤコビアン行列式が負（det(J) < 0）の領域を検出しました。心理距離の局所的な折り返し・自己交差が生じています。誤差を隠さず表示しています（「正則化スムージング」と比較可能）。',
    underConstrainedWarning:
      '観測グラフはまだ 2 次元剛性条件を満たしていません（未観測地点・次数不足・橋辺が存在します）。破線リングが不確実性の高い領域を示しています。',

    errorSectionTitle: '02 · 距離誤差とスケール歪み',
    errorSectionLead: '各ランドマーク対の主観距離・実測直線距離・相対誤差・2D MDS 残差を比較します。',
    scatterTitle: '主観距離 vs 実測直線距離',
    scatterXAxis: '実測直線距離 (km)',
    scatterYAxis: '主観推定距離 (km)',
    tablePair: '地点ペア',
    tableEstimated: '推定 (km)',
    tableTrue: '実測 (km)',
    tableAbsErr: '絶対誤差',
    tableRelErr: '相対誤差',
    tableMdsRes: 'MDS 残差',

    consistencyTitle: '03 · 空間整合性と 2 次元ユークリッド埋め込み解析',
    consistencyLead:
      '主観距離は必ずしも距離空間の公理を満たしません。完全観測された三角形の不等式違反を検出し、観測不足・非ユークリッド性・数値誤差を分離して診断します。',
    noViolations: '完全観測された三角形に三角不等式違反は見つかりませんでした。',
    violationExplainer:
      'ユークリッド平面では 2 点間の直線距離は他点を経由する和（a + b ≥ c）を超えません。主観距離がこれを破ると三角形が閉じず、MDS は最小二乗近似に留まり幾何学的残差が残ります。',
    embeddabilityTitle: '残差要因の分解診断',
    factorUnderConstrained: '観測不足・自由度過剰',
    factorNonEuclidean: '非ユークリッド・非距離矛盾',
    factorNumerical: '数値最適化の多初期値分散',
    diagUnderConstrained: '主要因：観測が疎であり、2次元幾何学的な拘束が十分ではありません。',
    diagNonEuclidean: '主要因：主観距離に非ユークリッド的な歪み・三角不等式違反が存在します。',
    diagNumerical: '主要因：局所解のばらつきが見られます。交差ペアを追加すると安定します。',
    diagWellEmbedded: '主要因：十分に拘束されており、2次元ユークリッド平面と整合的です。',
    gramSpectrumNote: '中心化グラム行列の固有値スペクトル',

    reportTitle: '04 · 個人認知地理レポート',
    reportLead: '実測値から決定論的に算出されたサマリーです。データ不足の項目については断定的な結論を避けます。',
    copiedShareLink: '実験レポートの要約をコピーしました',

    groupTitle: '集団メンタルマップ研究',
    groupLead:
      '匿名参加者の距離推定を集計し、「生距離の中央値集計→MDS」と「個人地図の剛体整列後平均」の両面から集団の空間認知を比較します。',
    groupComparisonLabel: '比較軸',
    compAll: '全サンプル',
    compLocalVsVisitor: '地元住民 vs 観光客',
    compLongVsShort: '長期居住 vs 短期滞在',
    compTransitVsDriving: '公共交通 vs 車',
    compFamiliarity: '馴染み度別',
    aggMethodRaw: '生距離の中央値集計 → MDS',
    aggMethodAligned: '個人地図の整列後平均',
    groupSmallSampleWarning:
      '統計上の注意：現在のサンプル数は少数（N < 15）です。探索的な集計結果として参照し、母集団を代表する統計結論とは見なさないでください。',
    groupEmptyState: 'この都市・条件にはまだ匿名データがありません。実験を完了して匿名保存すると即時反映されます。',
    groupSessionsCount: 'セッション数 (N)',
    groupAlignedCount: '整列済み個人数',
    groupMeanScale: '個人平均スケール',
    cohortNames: {
      all: '全回答',
      local: '地元住民',
      visitor: '観光客・初訪',
      longTerm: '長期居住あり',
      shortTerm: '長期居住なし',
      transit: '公共交通ユーザー',
      driving: '車・タクシー',
      familiar: 'よく知っている',
      occasional: '時々訪れる',
    },

    footerOsm: '地図データ：© OpenStreetMap contributors (ODbL 1.0)。すべての計算はローカルで実行されます。',
    footerPrivacy: '匿名セッションID・距離推定・回答時間・確信度のみを記録します。',
  },
};
