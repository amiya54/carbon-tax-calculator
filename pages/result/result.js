var tax = require('../../utils/tax.js');

function fmt(value, digits) {
    var n = Number(value);
    if (isNaN(n)) return '-';
    return n.toFixed(digits === undefined ? 2 : digits);
}

Page({
    data: {
        ready: false,
        note: '',
        savedNote: '',
        summaryLabel: '',
        co2TtwText: '',
        co2eqWtwText: '',
        gfiText: '',
        energyText: '',
        fuelLine: '',
        routeCards: [],
        primaryLabel: '',
        primaryAmountText: '',
        primaryNativeText: '',
        primaryFormula: '',
        primaryNote: '',
        imoBadge: '',
        imoBadgeClass: '',
        imoDeficitText: '',
        perTripText: '',
        perTonText: '',
        detailRows: [],
        disclaimer: ''
    },

    onLoad: function () {
        var app = getApp();
        var result = app.globalData.taxResult;
        if (!result || result.error) {
            this.setData({ ready: false, note: '没有可展示的测算结果，请返回输入页重新计算。' });
            return;
        }

        var routeCards = [];
        for (var i = 0; i < result.routes.length; i++) {
            var r = result.routes[i];
            var rows = [];
            for (var j = 0; j < r.rows.length; j++) {
                rows.push({ label: r.rows[j].label, value: r.rows[j].value });
            }
            routeCards.push({
                key: r.key,
                label: r.label,
                amountText: tax.money(r.amount),
                nativeText: r.nativeUnit === 'CNY'
                    ? '¥ ' + fmt(r.nativeAmount, 0)
                    : fmt(r.nativeAmount, 2) + ' ' + r.nativeUnit,
                rows: rows,
                formula: r.formula,
                note: r.note,
                notApplicable: !r.applicable,
                isPrimary: r.key === result.primary.key
            });
        }

        var imo = result.routes[1];
        var detailRows = [
            { label: '主机燃油', value: fmt(result.mainFuelT, 0) + ' t（' + result.mainFuelLabel + '）' },
            { label: '辅机燃油', value: fmt(result.auxFuelT, 0) + ' t（' + result.auxFuelLabel + '）' },
            { label: 'TtW CO₂', value: fmt(result.co2Ttw, 1) + ' t' },
            { label: 'WtW CO₂eq', value: fmt(result.co2eqWtw, 1) + ' t' },
            { label: '年度能量', value: fmt(result.energyMJ / 1e6, 2) + ' TJ' },
            { label: 'WtW 强度', value: fmt(result.gfi, 2) + ' gCO₂eq/MJ' },
            { label: '年航次 / 单航次载货', value: fmt(result.trips, 0) + ' / ' + fmt(result.cargoPerTrip, 0) + ' t' }
        ];

        var perTrip = result.trips > 0 ? '¥ ' + tax.money(result.primary.amount / result.trips) : '';
        var perTon = result.annualCargo > 0
            ? '¥ ' + (result.primary.amount / result.annualCargo).toFixed(2) + ' /t 货'
            : '';

        this.setData({
            ready: true,
            savedNote: app.globalData.taxSaved || '',
            summaryLabel: result.primary.label,
            co2TtwText: fmt(result.co2Ttw, 0),
            co2eqWtwText: fmt(result.co2eqWtw, 0),
            gfiText: fmt(result.gfi, 1),
            energyText: fmt(result.energyMJ / 1e6, 1),
            fuelLine: result.mainFuelLabel + ' + ' + result.auxFuelLabel,
            routeCards: routeCards,
            primaryLabel: result.primary.label,
            primaryAmountText: tax.money(result.primary.amount),
            primaryNativeText: result.primary.nativeUnit === 'CNY'
                ? '¥ ' + fmt(result.primary.nativeAmount, 0)
                : fmt(result.primary.nativeAmount, 2) + ' ' + result.primary.nativeUnit,
            primaryFormula: result.primary.formula,
            primaryNote: result.primary.note,
            imoBadge: imo.isDeficit ? '赤字 · 需购单位' : '盈余 · 可产生单位',
            imoBadgeClass: imo.isDeficit ? 'badge-warn' : 'badge-good',
            imoDeficitText: fmt(Math.abs(imo.deficit), 0) + ' tCO₂eq',
            perTripText: perTrip,
            perTonText: perTon,
            detailRows: detailRows,
            disclaimer: result.disclaimer
        });
    },

    goBack: function () {
        wx.navigateBack();
    },

    goHistory: function () {
        wx.navigateTo({ url: '/pages/history/history' });
    }
});
