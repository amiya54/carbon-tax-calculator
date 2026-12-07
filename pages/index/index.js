var fuels = require('../../utils/fuels.js');
var tax = require('../../utils/tax.js');
var store = require('../../utils/store.js');

var ROUTES = [
  { key: 'intra', label: '欧盟港口之间（100% 计入）' },
  { key: 'inout', label: '进出欧盟港口（50% 计入）' },
  { key: 'other', label: '非欧盟航段（不计入）' }
];

var YEARS = ['2024', '2025', '2026', '2027', '2028', '2029', '2030'];

Page({
  data: {
    title: '船舶碳税测算',
    subtitle: '燃油消耗 → 排放 → 四种口径应缴金额',
    fuelList: fuels.FUELS,
    routeLabels: ['欧盟港口之间（100% 计入）', '进出欧盟港口（50% 计入）', '非欧盟航段（不计入）'],
    years: YEARS,
    routeIndex: 1,
    yearIndex: 2,
    mainFuelIndex: 0,
    auxFuelIndex: 0,
    imoTargetIndex: 0,
    imoTargets: tax.IMO_TARGETS,
    form: {
      mainFuelT: '5200',
      auxFuelT: '400',
      euRoute: 'inout',
      euYear: '2026',
      euaPrice: '80',
      eurCny: '7.8',
      imoTargetKey: '2028',
      imoCustomGfi: '77.44',
      tier1Price: '100',
      tier2Price: '380',
      usdCny: '7.2',
      customPrice: '100',
      ceaPrice: '90',
      tripsPerYear: '5',
      cargoTonsPerTrip: '180000'
    },
    customCurrency: 'CNY',
    customScope: 'ttw',
    errors: {},
    formError: '',
    historyCount: 0,
    resultReady: false
  },

  onLoad: function () {
    this.refreshHistoryCount();
  },

  onShow: function () {
    this.refreshHistoryCount();
  },

  refreshHistoryCount: function () {
    var result = store.list();
    this.setData({ historyCount: (result.data || []).length });
  },

  handleInput: function (event) {
    var field = event.currentTarget.dataset.field;
    if (!field) return;
    var update = {};
    update['form.' + field] = event.detail.value;
    update['errors.' + field] = '';
    update.formError = '';
    this.setData(update);
  },

  onPicker: function (event) {
    var which = event.currentTarget.dataset.which;
    var index = Number(event.detail.value);
    var update = {};
    if (which === 'route') {
      update.routeIndex = index;
      update['form.euRoute'] = ROUTES[index].key;
    } else if (which === 'year') {
      update.yearIndex = index;
      update['form.euYear'] = YEARS[index];
    } else if (which === 'mainFuel') {
      update.mainFuelIndex = index;
    } else if (which === 'auxFuel') {
      update.auxFuelIndex = index;
    } else if (which === 'imoTarget') {
      update.imoTargetIndex = index;
      update['form.imoTargetKey'] = tax.IMO_TARGETS[index].key;
    }
    this.setData(update);
  },

  setCustomCurrency: function (event) {
    this.setData({ customCurrency: event.currentTarget.dataset.value });
  },

  setCustomScope: function (event) {
    this.setData({ customScope: event.currentTarget.dataset.value });
  },

  validate: function () {
    var form = this.data.form;
    var errors = {};
    var mainT = parseFloat(form.mainFuelT);
    var auxT = parseFloat(form.auxFuelT);
    if (isNaN(mainT) && isNaN(auxT)) {
      errors.mainFuelT = '至少填写一项燃油消耗量';
    } else if ((!isNaN(mainT) && mainT < 0) || (!isNaN(auxT) && auxT < 0)) {
      errors.mainFuelT = '燃油消耗量不能为负';
    } else if ((isNaN(mainT) ? 0 : mainT) + (isNaN(auxT) ? 0 : auxT) <= 0) {
      errors.mainFuelT = '至少填写一项大于 0 的燃油消耗量';
    }
    var numericFields = ['euaPrice', 'eurCny', 'tier1Price', 'tier2Price', 'usdCny',
      'customPrice', 'ceaPrice', 'tripsPerYear', 'cargoTonsPerTrip'];
    for (var i = 0; i < numericFields.length; i++) {
      var f = numericFields[i];
      var v = parseFloat(form[f]);
      if (!isNaN(v) && v < 0) errors[f] = '不能为负';
    }
    var key = Object.keys(errors)[0];
    return { valid: !key, errors: errors, summary: key ? errors[key] : '' };
  },

  calculate: function () {
    var validation = this.validate();
    if (!validation.valid) {
      this.setData({ errors: validation.errors, formError: validation.summary });
      return;
    }
    var form = this.data.form;
    var input = {
      mainFuelT: form.mainFuelT,
      mainFuelKey: fuels.FUELS[this.data.mainFuelIndex].key,
      auxFuelT: form.auxFuelT,
      auxFuelKey: fuels.FUELS[this.data.auxFuelIndex].key,
      euRoute: form.euRoute,
      euYear: form.euYear,
      euaPrice: form.euaPrice,
      eurCny: form.eurCny,
      imoTargetKey: form.imoTargetKey,
      imoCustomGfi: form.imoCustomGfi,
      tier1Price: form.tier1Price,
      tier2Price: form.tier2Price,
      usdCny: form.usdCny,
      customPrice: form.customPrice,
      customCurrency: this.data.customCurrency,
      customScope: this.data.customScope,
      ceaPrice: form.ceaPrice,
      tripsPerYear: form.tripsPerYear,
      cargoTonsPerTrip: form.cargoTonsPerTrip
    };
    var result = tax.calcTax(input);
    if (result.error) {
      this.setData({ formError: result.error });
      return;
    }

    var summary = {
      mainFuel: result.mainFuelLabel + ' ' + result.mainFuelT.toFixed(0) + ' t',
      auxFuel: result.auxFuelLabel + ' ' + result.auxFuelT.toFixed(0) + ' t',
      co2Ttw: result.co2Ttw.toFixed(0),
      gfi: result.gfi.toFixed(1),
      primaryLabel: result.primary.label,
      primaryAmount: tax.money(result.primary.amount)
    };

    var saved = store.add({ input: input, summary: summary, routes: result.routes });

    var app = getApp();
    app.globalData.taxResult = result;
    app.globalData.taxInput = input;
    app.globalData.taxSummary = summary;
    app.globalData.taxSaved = saved.error ? '本地记录保存失败' : '';

    this.setData({ formError: '', errors: {}, resultReady: true });
    wx.navigateTo({ url: '/pages/result/result' });
  },

  goHistory: function () {
    wx.navigateTo({ url: '/pages/history/history' });
  }
});
