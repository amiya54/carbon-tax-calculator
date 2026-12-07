/**
 * 碳税测算内核：燃油消耗 -> 排放 -> 四种口径应缴/应购金额
 *
 * 口径来源与边界（务必随结果一起展示，不做履约依据）：
 *  1. EU ETS 航运：欧盟内航段 100%、进出欧盟航段 50% 计入；
 *     分阶段缴纳比例 2024=40% / 2025=70% / 2026 起=100%。
 *     本工具按「覆盖排放 × 缴纳比例 × EUA 价」估算应缴，
 *     未逐船核算免费配额抵扣，结果为上界；2026 起 CH4/N2O 纳入与否以当期法规为准。
 *  2. IMO 净零框架（GFI）：基线 93.3 gCO2eq/MJ（2008 船队平均）；
 *     2028 直标 -17%、2035 直标 -43%（MEPC 83 通过稿/公开解读）。
 *     赤字/盈余 × 补救单位价格（Tier1 100 / Tier2 380 USD/t，草案值，可能变化）。
 *     框架 2025-10 特别会议休会未通过，表决推迟至 2026 年底，最早约 2028 生效。
 *  3. 自定义碳价：自设单价 × TtW CO2，通用口径。
 *  4. 中国全国碳市场：CEA 价 × TtW CO2 试算；目前不覆盖航运，仅作参照。
 *
 * 排放计算：
 *  TtW CO2(t)   = Σ 燃油量(t) × CF
 *  WtW CO2eq(t) = Σ 燃油量(t) × 1000(kg/t) × LHV(MJ/kg) × WtW(g/MJ) / 1e6
 *  注意：本工具为内部预研估算，不是核查报告或履约申报结果。
 */

var fuels = require('./fuels.js');

var EU_PHASE = { 2024: 0.40, 2025: 0.70, 2026: 1.00, 2027: 1.00, 2028: 1.00, 2029: 1.00, 2030: 1.00 };

var IMO_TARGETS = [
  { key: '2028', label: '2028 直标（-17%）', factor: 0.83 },
  { key: '2030', label: '2030 直标（-24.5%，线性示意）', factor: 0.755 },
  { key: '2035', label: '2035 直标（-43%）', factor: 0.57 },
  { key: 'custom', label: '自定义强度目标', factor: null }
];

function num(value, fallback) {
  var n = parseFloat(value);
  return isNaN(n) ? fallback : n;
}

function money(value) {
  if (!isFinite(value)) return '—';
  var abs = Math.abs(value);
  if (abs >= 1e8) return (value / 1e8).toFixed(2) + ' 亿';
  if (abs >= 1e4) return (value / 1e4).toFixed(2) + ' 万';
  return value.toFixed(0);
}

/**
 * 输入：
 *  mainFuelT, mainFuelKey, auxFuelT, auxFuelKey
 *  euRoute: 'intra' | 'inout' | 'other'   EU ETS 航段类型
 *  euYear: 2024..2030
 *  euaPrice: 欧元/tCO2
 *  eurCny: 人民币/欧元
 *  imoTargetKey: '2028'|'2030'|'2035'|'custom'
 *  imoCustomGfi: 自定义 WtW 目标 gCO2eq/MJ
 *  tier1Price, tier2Price: USD/tCO2eq
 *  usdCny: 人民币/美元
 *  customPrice: 自定义碳价（数值）
 *  customCurrency: 'CNY' | 'USD'
 *  customScope: 'ttw' | 'wtw'
 *  ceaPrice: 元/tCO2
 *  tripsPerYear: 年航次数（用于单航次折算）
 *  cargoTonsPerTrip: 单航次载货吨数（用于单位运输成本）
 */
function calcTax(input) {
  var mainFuel = fuels.getFuel(input.mainFuelKey);
  var auxFuel = fuels.getFuel(input.auxFuelKey);
  var mainT = num(input.mainFuelT, 0);
  var auxT = num(input.auxFuelT, 0);
  if (mainT < 0 || auxT < 0) return { error: '燃油消耗量不能为负' };
  if (mainT + auxT <= 0) return { error: '请至少填写一项大于 0 的燃油消耗量' };

  // 排放与能量
  var co2Ttw = mainT * mainFuel.cf + auxT * auxFuel.cf;
  var mainEnergy = mainT * 1000 * mainFuel.lhv;
  var auxEnergy = auxT * 1000 * auxFuel.lhv;
  var energyMJ = mainEnergy + auxEnergy;
  var co2eqWtw = (mainEnergy * mainFuel.wtw + auxEnergy * auxFuel.wtw) / 1e6;
  var gfi = energyMJ > 0 ? (co2eqWtw * 1e6 / energyMJ) : 0;

  var trips = num(input.tripsPerYear, 0);
  var cargoPerTrip = num(input.cargoTonsPerTrip, 0);
  var annualCargo = trips * cargoPerTrip;

  // ── 口径 1：EU ETS 航运 ──────────────────────────────────────────
  var routeRatio = input.euRoute === 'intra' ? 1 : (input.euRoute === 'inout' ? 0.5 : 0);
  var euYear = Math.round(num(input.euYear, 2026));
  var phase = EU_PHASE[euYear] !== undefined ? EU_PHASE[euYear] : 1;
  var euaPrice = num(input.euaPrice, 80);
  var eurCny = num(input.eurCny, 7.8);
  var euCoveredCo2 = co2Ttw * routeRatio * phase;
  var euPayEur = euCoveredCo2 * euaPrice;
  var eu = {
    key: 'euets',
    label: 'EU ETS 航运',
    amount: euPayEur * eurCny,
    nativeAmount: euPayEur,
    nativeUnit: 'EUR',
    currency: 'CNY',
    applicable: routeRatio > 0,
    rows: [
      { label: '航段覆盖比例', value: (routeRatio * 100).toFixed(0) + '%' },
      { label: euYear + ' 年缴纳比例', value: (phase * 100).toFixed(0) + '%' },
      { label: '覆盖排放量', value: euCoveredCo2.toFixed(1) + ' tCO₂' },
      { label: 'EUA 碳价', value: euaPrice.toFixed(2) + ' EUR/t' },
      { label: '汇率', value: eurCny.toFixed(2) + ' CNY/EUR' }
    ],
    formula: 'TtW CO₂ × 航段比例 × 年度缴纳比例 × EUA 价 × 汇率',
    note: '未逐船核算免费配额抵扣，结果为上界估算；2026 起 CH4/N2O 是否计入以当期法规为准。' +
      (routeRatio === 0 ? ' 当前航段类型不在 EU ETS 覆盖范围，应缴为 0。' : '')
  };

  // ── 口径 2：IMO 净零框架 GFI ──────────────────────────────────────
  var target = fuels.IMO_BASE_2008 * 0.83;
  var targetLabel = '2028 直标（-17%）';
  var imoKey = input.imoTargetKey || '2028';
  for (var i = 0; i < IMO_TARGETS.length; i++) {
    if (IMO_TARGETS[i].key === imoKey) {
      targetLabel = IMO_TARGETS[i].label;
      target = IMO_TARGETS[i].factor !== null
        ? fuels.IMO_BASE_2008 * IMO_TARGETS[i].factor
        : num(input.imoCustomGfi, 77.44);
      break;
    }
  }
  var deltaIntensity = gfi - target; // 正=赤字，负=盈余
  var imoTonnes = deltaIntensity * energyMJ / 1e6;
  var tier1 = num(input.tier1Price, 100);
  var tier2 = num(input.tier2Price, 380);
  var usdCny = num(input.usdCny, 7.2);
  var imoPayUsd = Math.max(0, imoTonnes) * tier1;
  var imo = {
    key: 'imo',
    label: 'IMO 净零框架（GFI）',
    amount: imoPayUsd * usdCny,
    nativeAmount: imoPayUsd,
    nativeUnit: 'USD',
    currency: 'CNY',
    applicable: true,
    deficit: imoTonnes,
    isDeficit: imoTonnes > 0,
    rows: [
      { label: '实际 WtW 强度', value: gfi.toFixed(2) + ' gCO₂eq/MJ' },
      { label: targetLabel, value: target.toFixed(2) + ' gCO₂eq/MJ' },
      { label: '强度差', value: (deltaIntensity > 0 ? '+' : '') + deltaIntensity.toFixed(2) + ' g/MJ' },
      { label: imoTonnes > 0 ? '赤字量' : '盈余量', value: Math.abs(imoTonnes).toFixed(0) + ' tCO₂eq' },
      { label: 'Tier1 补救价', value: tier1.toFixed(0) + ' USD/t' },
      { label: 'Tier2 补救价', value: tier2.toFixed(0) + ' USD/t' },
      { label: '汇率', value: usdCny.toFixed(2) + ' CNY/USD' }
    ],
    formula: 'max(0, 实际 GFI − 目标 GFI) × 年度能量 ÷ 10⁶ × Tier1 价 × 汇率',
    note: '草案值，可能变化；框架 2025-10 休会未通过，表决推迟至 2026 年底，最早约 2028 生效。' +
      ' 盈余单位能否变现取决于最终文本与 Fund 机制，账面价值只作上界情景。' +
      ' 本工具按单一目标强度估算，未做双轨达标/基标分档。'
  };

  // ── 口径 3：自定义碳价 ────────────────────────────────────────────
  var customPrice = num(input.customPrice, 100);
  var customCurrency = input.customCurrency === 'USD' ? 'USD' : 'CNY';
  var customScope = input.customScope === 'wtw' ? 'wtw' : 'ttw';
  var customBaseT = customScope === 'wtw' ? co2eqWtw : co2Ttw;
  var customFx = customCurrency === 'USD' ? usdCny : 1;
  var custom = {
    key: 'custom',
    label: '自定义碳价',
    amount: customPrice * customBaseT * customFx,
    nativeAmount: customPrice * customBaseT,
    nativeUnit: customCurrency,
    currency: 'CNY',
    applicable: true,
    rows: [
      { label: '排放口径', value: customScope === 'wtw' ? 'WtW CO₂eq' : 'TtW CO₂' },
      { label: '计算基数', value: customBaseT.toFixed(1) + ' t' },
      { label: '自设碳价', value: customPrice.toFixed(2) + ' ' + customCurrency + '/t' },
      { label: '汇率（如美元）', value: customCurrency === 'USD' ? usdCny.toFixed(2) + ' CNY/USD' : '—' }
    ],
    formula: '自设碳价 × ' + (customScope === 'wtw' ? 'WtW CO₂eq' : 'TtW CO₂') + ' × 汇率',
    note: '通用试算口径，不代表任何现行法定税负。'
  };

  // ── 口径 4：中国全国碳市场 ────────────────────────────────────────
  var ceaPrice = num(input.ceaPrice, 90);
  var cea = {
    key: 'cea',
    label: '中国全国碳市场（参照）',
    amount: ceaPrice * co2Ttw,
    nativeAmount: ceaPrice * co2Ttw,
    nativeUnit: 'CNY',
    currency: 'CNY',
    applicable: true,
    rows: [
      { label: '排放口径', value: 'TtW CO₂' },
      { label: '计算基数', value: co2Ttw.toFixed(1) + ' tCO₂' },
      { label: 'CEA 价格', value: ceaPrice.toFixed(2) + ' CNY/t' }
    ],
    formula: 'TtW CO₂ × CEA 价',
    note: '全国碳市场目前不覆盖航运，此项仅作价格量级参照，不是应缴义务。'
  };

  var routes = [eu, imo, custom, cea];

  // 默认口径：按 EU ETS -> IMO -> 自定义顺序取第一个适用项
  var primary = eu;
  for (var p = 0; p < routes.length; p++) {
    if (routes[p].applicable) { primary = routes[p]; break; }
  }

  function withUnit(item) {
    item.perTrip = trips > 0 ? item.amount / trips : null;
    item.perTonCargo = annualCargo > 0 ? item.amount / annualCargo : null;
    item.amountText = money(item.amount);
    return item;
  }
  for (var j = 0; j < routes.length; j++) withUnit(routes[j]);

  return {
    error: null,
    mainFuelLabel: mainFuel.label,
    auxFuelLabel: auxFuel.label,
    mainFuelT: mainT,
    auxFuelT: auxT,
    co2Ttw: co2Ttw,
    co2eqWtw: co2eqWtw,
    energyMJ: energyMJ,
    gfi: gfi,
    trips: trips,
    cargoPerTrip: cargoPerTrip,
    annualCargo: annualCargo,
    routes: routes,
    primary: primary,
    imoTargetLabel: targetLabel,
    imoEnergyNote: '能量按燃料 LHV 估算：主机 ' + mainEnergy.toFixed(0) +
      ' MJ、辅机 ' + auxEnergy.toFixed(0) + ' MJ',
    fuelNotes: [mainFuel.note, auxFuel.note],
    disclaimer: '本工具为内部预研估算，非核查报告或履约申报结果；' +
      '法规状态与价格随政策、市场变化，使用前请核对最新官方文本与成交价。'
  };
}

module.exports = {
  calcTax: calcTax,
  EU_PHASE: EU_PHASE,
  IMO_TARGETS: IMO_TARGETS,
  money: money
};
