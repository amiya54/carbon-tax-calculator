var store = require('../../utils/store.js');
var tax = require('../../utils/tax.js');

function formatDate(ts) {
    var d = new Date(ts);
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

Page({
    data: {
        records: [],
        empty: true,
        viewState: 'ready'
    },

    onShow: function () {
        this.load();
    },

    load: function () {
        var result = store.list();
        var records = [];
        var list = result.data || [];
        for (var i = 0; i < list.length; i++) {
            var r = list[i];
            var routes = r.routes || [];
            var primary = routes[0];
            for (var j = 0; j < routes.length; j++) {
                if (routes[j].key === 'euets' && routes[j].applicable) primary = routes[j];
            }
            records.push({
                id: r.id,
                dateText: formatDate(r.createdAt),
                mainFuel: (r.summary && r.summary.mainFuel) || '-',
                co2Text: (r.summary && r.summary.co2Ttw) || '-',
                gfiText: (r.summary && r.summary.gfi) || '-',
                primaryLabel: primary ? primary.label : '-',
                primaryAmount: primary ? tax.money(primary.amount) : '-',
                applicable: primary ? primary.applicable : false
            });
        }
        this.setData({ records: records, empty: records.length === 0, viewState: 'ready' });
    },

    onDelete: function (event) {
        var that = this;
        var id = event.currentTarget.dataset.id;
        wx.showModal({
            title: '删除记录',
            content: '确定删除这条测算记录吗？',
            success: function (res) {
                if (!res.confirm) return;
                var result = store.remove(id);
                if (result.error) {
                    wx.showToast({ title: result.error.message || '删除失败', icon: 'none' });
                    return;
                }
                that.load();
                wx.showToast({ title: '已删除', icon: 'success' });
            }
        });
    },

    onClear: function () {
        var that = this;
        wx.showModal({
            title: '清空记录',
            content: '确定清空全部本地测算记录吗？此操作不可撤销。',
            success: function (res) {
                if (!res.confirm) return;
                store.clear();
                that.load();
                wx.showToast({ title: '已清空', icon: 'success' });
            }
        });
    },

    onExport: function () {
        var result = store.list();
        var records = result.data || [];
        if (records.length === 0) {
            wx.showToast({ title: '暂无可导出的记录', icon: 'none' });
            return;
        }
        var app = getApp();
        app.globalData.exportPayload = {
            exportedAt: new Date().toISOString(),
            source: 'carbon-tax-calculator',
            records: records
        };
        wx.showModal({
            title: '导出记录',
            content: '共 ' + records.length + ' 条记录。可在后续版本中同步到项目仓库；当前版本请复制开发者工具控制台中的导出数据。',
            showCancel: false,
            success: function () {
                console.log('CARBON_TAX_EXPORT', JSON.stringify(app.globalData.exportPayload));
            }
        });
    },

    goBack: function () {
        wx.navigateBack();
    }
});
