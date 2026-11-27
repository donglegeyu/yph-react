# 带时分秒的时间列，列宽统一 180px

> Last updated: 2026-11-25

## 规则

所有列表页中格式为 `YYYY-MM-DD HH:mm:ss`（**带时分秒**）的时间列（创建时间 / 更新时间 / 接收时间 / 已读时间 / 申请时间等），列宽统一 **180px**。

- ❌ 不要用 155 / 160 / 165 / 170 等自造宽度——19 字符的时间串在 170px 下显示局促
- 仅日期（`YYYY-MM-DD`，不带时分秒）的列不适用本规则，用 120~140 即可
- 适用范围：SmartListTemplate / StatisticsListPage 的 `fields` 与 `columnFields`/`defaultColumnFields`（列设置宽度优先，两处都要同步改保持一致）
- 新建列表页时直接按 180 写，不要再问用户

## 背景

2026-11-25 消息中心迭代中，新建的「接收时间/已读时间」列用了 170px，用户指出局促并定规矩：带时分秒的时间列一律 180px，后面不要再犯。

## 存量待改（截至 2026-11-25，非 180 的时间列）

以下页面的时间列宽度不是 180，其中部分可能是不带时分秒的纯日期列（如 安检时间 checkDate、培训任务开始/结束时间 120px），改前需先核对渲染格式是否真的带时分秒：

- approval/BusinessBindingAdmin.tsx（更新时间 170）
- approval/MyApply.tsx（申请时间 170、授权时间 170）
- generator/PageGenerator.tsx（更新时间 160）
- common/CourseManage.tsx（创建时间 155）
- common/QuestionBankList.tsx（更新时间 165）
- common/UserManagement.tsx（创建时间 170）
- common/ModelManagement.tsx（更新时间 170）
- common/CraftsmanQuery.tsx（注册时间 160）
- common/QualityFeedbackList.tsx（创建时间 155）
- common/SecurityCheckQuery.tsx（安检时间 160，疑似纯日期）
- common/CoursewareManage.tsx（更新时间 165）
- common/TrainingTaskList.tsx（开始/结束时间 120、创建时间 155，需核对）
