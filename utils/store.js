/**
 * 本地历史记录数据层
 * 使用微信小程序本地存储，不依赖登录与网络。
 * 返回值统一为 { data, error }，与云端数据层调用形态一致，便于后续切换。
 */

var KEY = 'carbon_tax_records_v1';
var MAX = 100;

function readAll() {
  try {
    var value = wx.getStorageSync(KEY);
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return [];
  } catch (error) {
    return [];
  }
}

function writeAll(records) {
  try {
    wx.setStorageSync(KEY, records);
    return { data: records, error: null };
  } catch (error) {
    return { data: null, error: { code: 'CLIENT_EXCEPTION', message: '本地存储写入失败' } };
  }
}

function makeId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function list() {
  return { data: readAll(), error: null };
}

function add(record) {
  var records = readAll();
  var stored = {
    id: makeId(),
    createdAt: Date.now(),
    input: record.input,
    summary: record.summary,
    routes: record.routes
  };
  records.unshift(stored);
  if (records.length > MAX) records = records.slice(0, MAX);
  var result = writeAll(records);
  if (result.error) return result;
  return { data: stored, error: null };
}

function remove(id) {
  var records = readAll();
  var next = [];
  for (var i = 0; i < records.length; i++) {
    if (records[i].id !== id) next.push(records[i]);
  }
  if (next.length === records.length) {
    return { data: null, error: { code: 'NOT_FOUND_OR_FORBIDDEN', message: '记录不存在' } };
  }
  var result = writeAll(next);
  if (result.error) return result;
  return { data: null, error: null };
}

function clear() {
  return writeAll([]);
}

module.exports = {
  list: list,
  add: add,
  remove: remove,
  clear: clear,
  KEY: KEY
};
