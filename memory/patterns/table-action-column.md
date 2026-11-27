# 表格操作列标准形态（ActionCell + 列头对齐）

> Last updated: 2026-11-27

## 结论（以后表格操作列和内容按钮都按这个处理）

**按钮**：一律用组件库 `ActionCell`（`buttons=[{ key, label, onClick, danger?, confirm?, confirmTitle? }]`），**保留其原生左右 8px 内边距**——禁止覆盖 `.action-btn` 的 padding 去贴列头（改按钮 padding 是错误方向，已踩过两次坑）。

**列头对齐**：操作列表头通过 `onHeaderCell` 加左 24px 内边距，让「操作」文案与按钮文字左边缘对齐。常量照抄组件库 `shared-components/tableActionColumn.js` 的 `createActionColumn`（SmartListTemplate 与 StatisticsListPage 共用的标准实现）：

```tsx
// 照抄组件库 createActionColumn：左 24 = 单元格横向 16 + 按钮自身 8，表头与按钮文字对齐
const ACTION_COLUMN_HEADER_STYLE = { paddingLeft: 24, paddingRight: 16 }

{
  title: '操作',
  width: 110,
  onHeaderCell: () => ({ style: ACTION_COLUMN_HEADER_STYLE }),
  render: (_, row) => (
    <ActionCell
      buttons={[
        { key: 'edit', label: '编辑', onClick: () => {} },
        { key: 'delete', label: '删除', confirm: true, confirmTitle: '确定删除吗？', onClick: () => {} },
      ]}
    />
  ),
}
```

## 组件库源码依据

`node_modules/@donglegeyu/company-ui/dist/es/shared-components/tableActionColumn.js`：

- `ACTION_COLUMN_HEADER_STYLE = { paddingLeft: 24, paddingRight: 16 }`
- `createActionColumn()` 返回 `fixed: 'right'` + `align: 'left'` + `onHeaderCell`
- SmartListTemplate 的 `actionColumn` 配置最终就是走这个函数

## 踩坑记录（不要重蹈）

1. ❌ 覆盖 `.action-btn { padding-left: 0 }` 让按钮贴列头 → 破坏组件库原生形态（按钮左右间距消失）
2. ❌ 凭截图猜对齐方式 → 先读组件库源码（`tableActionColumn.js`）再动手
3. 参照页：新增常规采购页（RegularPurchaseCreate.tsx）明细表 + 附件表操作列已按此定稿
