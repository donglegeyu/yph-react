# 设计稿是原型，UI 形态以公司组件库标准为准

> Last updated: 2026-11-26

## 决策内容

**MasterGo 设计稿只定义业务字段、业务流程和信息架构（有哪些字段、哪些区块、哪些表格列），不定义像素级 UI 规格（列数、label 宽度、卡片结构等）。UI 形态一律对齐 @donglegeyu/company-ui 组件库标准形态。**

用户原话（2026-11-26）：「我需要你跟公司组件库，业务直接对齐，一开始我就说了，设计稿是原型」

## 背景（为什么会定这条规矩）

「常规采购新增页」开发中，AI 按 MasterGo DSL 逐像素还原了设计稿的 3 列表单网格（列宽 370、label 113px），用户质疑「为什么不是组件库多列表单的 4 列」——组件库标准表单页是响应式列数（宽屏 4 列）。逐像素还原导致页面形态偏离组件库标准，返工重写。

## 执行标准（表单页范例）

照抄项目标杆页 [CraftsmanForm.tsx](../../react-system/src/pages/common/CraftsmanForm.tsx) 的范式：

| 要素 | 标准做法 | 禁止做法 |
|------|---------|---------|
| 页面外壳 | `FormPageTemplate`（自带 PageTitle 返回栏 + 白卡片 + fixed 页脚） | 自绘 `__card` 白卡 + 手放 FormFooterActions |
| 表单网格 | `CompanyRow gutter={24}` + `CompanyCol span={colSpan}`，colSpan 响应式（宽<560→24 / <860→12 / <1200→8 / else→6，ResizeObserver） | 按设计稿写死 span={8} 三列 |
| label 宽度 | `--company-label-max-width: 8em`（自适应内容，最大 8 字） | 写死 113px |
| 控件宽度 | `.ant-select/.ant-cascader/.ant-picker/.ant-input/.ant-input-number { width: 100% }`（嵌套在页面根类下） | 按设计稿写死控件宽 |
| 区块标题 | `SectionTitle`（自带竖条） | 自绘竖条 |

## 判断口径

拿到设计稿先问：这是「业务信息」（字段/流程/列清单）还是「视觉规格」（列数/间距/像素）？
- 业务信息 → 全部采纳进组件库标准形态
- 视觉规格 → 忽略，走组件库标准（FormPageTemplate / SmartListTemplate / BaseInfoForm 等模板默认形态）

仅当设计稿明确标注了与组件库默认不同且产品确认要的视觉（如特殊营销页）才逐像素还原。
