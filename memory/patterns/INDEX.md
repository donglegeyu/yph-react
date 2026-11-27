# Patterns Index

> 可复用代码模式（框架无关）

| Pattern | Scene | File |
|---------|-------|------|
| API 调用 | axios 封装、统一错误处理、拦截器 | [api-call.md](./api-call.md) |
| 防抖节流 | 搜索输入、按钮防重复点击、resize | [debounce-throttle.md](./debounce-throttle.md) |
| SmartListTemplate 列字段 | company-ui 列表新增字段不显示 | [smartlisttemplate-column.md](./smartlisttemplate-column.md) |
| company-ui hideInFilter patch | 字段仅在列表/列设置显示，不在筛选区显示 | [company-ui-hideInFilter-patch.md](./company-ui-hideInFilter-patch.md) |
| 避免 inline style | 项目样式规范：className + SCSS，不用 inline style | [avoid-inline-style.md](./avoid-inline-style.md) |
| company-ui CompanyUpload 无 Dragger | CompanyUpload.Dragger 导致页面崩溃，用 antd Upload.Dragger 替代 | [company-upload-no-dragger.md](./company-upload-no-dragger.md) |
| 表格操作列标准形态 | ActionCell 按钮 8px 原生 padding 不动，列头 onHeaderCell paddingLeft:24 对齐（组件库 createActionColumn 同款） | [table-action-column.md](./table-action-column.md) |
