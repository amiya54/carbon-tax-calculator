/**
 * 船用燃料参数表
 * 口径来源：
 *  - CF（碳转换因子，tCO2/t 燃料）：MEPC.364(79) / IMO 2022 Guidelines on the method of calculation
 *    of the attained EEXI / CII，与 cii-predictor 工程保持一致
 *  - LHV（低位热值，MJ/kg）：ISO 8217 / DNV Fuel Ready 公开量级值
 *  - wtW（Well-to-Wake 强度，gCO2eq/MJ）：IMO 净零框架 2008 基线 93.3；
 *    VLSFO 91.6 与巴西甘蔗乙醇 35.0 沿用本项目《乙醇动力改造·预研核算备忘》口径
 *
 * 说明：本表为估算参数，不同批次/认证链的真实值会有差异，不用于履约申报。
 */

var FUELS = [
  {
    key: 'hfo', label: '重油 HFO / VLSFO', cf: 3.114, lhv: 42.7, wtw: 91.6,
    note: 'CF 按 MEPC.364(79)；WtW 91.6 取本项目备忘 VLSFO 值'
  },
  {
    key: 'lfo', label: '轻油 LFO', cf: 3.151, lhv: 42.7, wtw: 92.0,
    note: 'WtW 为估算参照值，接近 VLSFO'
  },
  {
    key: 'mgo', label: '柴油 / MGO / MDO', cf: 3.206, lhv: 42.7, wtw: 93.0,
    note: 'WtW 为估算参照值'
  },
  {
    key: 'lng', label: 'LNG', cf: 2.750, lhv: 50.0, wtw: 78.0,
    note: 'WtW 含甲烷滑移估算，实际随发动机与逃逸率差异大'
  },
  {
    key: 'lpgp', label: 'LPG（丙烷）', cf: 3.000, lhv: 46.3, wtw: 86.0,
    note: 'WtW 为估算参照值'
  },
  {
    key: 'lpgb', label: 'LPG（丁烷）', cf: 3.030, lhv: 45.7, wtw: 86.0,
    note: 'WtW 为估算参照值'
  },
  {
    key: 'ethane', label: '乙烷', cf: 2.927, lhv: 49.0, wtw: 82.0,
    note: 'WtW 为估算参照值'
  },
  {
    key: 'methanol', label: '甲醇（天然气制）', cf: 1.375, lhv: 19.9, wtw: 118.0,
    note: 'TtW 低但上游排放高；天然气制甲醇 WtW 可高于燃油'
  },
  {
    key: 'greenMethanol', label: '绿色甲醇（生物质/绿氢）', cf: 1.375, lhv: 19.9, wtw: 30.0,
    note: 'WtW 30.0 取本项目备忘参照值'
  },
  {
    key: 'ethanol', label: '乙醇（巴西甘蔗认证）', cf: 1.913, lhv: 26.8, wtw: 35.0,
    note: 'WtW 35.0 取 RenovaBio 认证链公开值'
  }
];

function getFuel(key) {
  for (var i = 0; i < FUELS.length; i++) {
    if (FUELS[i].key === key) return FUELS[i];
  }
  return FUELS[0];
}

module.exports = {
  FUELS: FUELS,
  getFuel: getFuel,
  IMO_BASE_2008: 93.3
};
