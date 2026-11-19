> Last updated: 2026-11-19

# 模板组件按钮位置 3 次返工才命中（StatisticsListPage / TreeTableTemplate 工具栏槽位）

## 现象

用户管理页改造（TreeTableTemplate 左树右表）时，新增用户按钮位置调整了 3 遍才与官方 demo 一致：

| 遍次 | 放的位置 | 为什么错 |
|------|---------|---------|
| 1 | `titleActions`（标题栏右上角） | 凭 prop 名直觉发挥，未读 skill 插槽纪律（该处只允许放帮助入口） |
| 2 | `toolbarLeftExtra`（搜索框右侧） | **skill 当时明确写着"新增/导出等业务按钮放这里"**——skill 指引本身与官方 demo 相反 |
| 3 | `toolbarRightExtra`（列设置图标左侧） | ✅ 官方 demo（demo-tree-table-template-basic）固定位置 |

## 根因（三层）

1. **skill 存在错误指引**：SKILL.md 的 StatisticsListPage props 表写着"新增放 toolbarLeftExtra"，与 demo 实际相反——第 2 遍是" faithfully 遵守了错误的规范"
2. **两家族 API 无确定性默认值**：`toolbarLeftExtra` / `toolbarRightExtra` 都算"业务按钮槽"时，AI 只能靠直觉挑（挑左边，错）
3. **llms.txt 与 skill 冲突**：llms.txt slot discipline 写 titleActions 可放 "CompanyButton groups"，skill 红线说只放帮助入口——AI 必读的第一入口先给了错误暗示

## 正确结论（速查）

| 模板 | 主业务按钮（新增/导出/批量） | 次级工具（视图切换） | 帮助入口 |
|------|---------------------------|-------------------|---------|
| SmartListTemplate | `toolbarActions`（左侧） | `toolbarRightActions`（右侧） | `titleActions` |
| StatisticsListPage / TreeTableTemplate | **`toolbarRightExtra`（列设置图标左侧）** | `toolbarLeftExtra`（搜索框右侧） | `titleActions` |

## 已修复（防复发）

- `company-ui-for-agents` 本地 skill + 仓库正本（`company-ui-skills/skills/company-ui/SKILL.md` v1.12.6）：文件头部加「〇.五 按钮位置速查表」（确定性答案放 AI 最先读到的位置），修正 4 处错误指引
- `company-ui-skills/llms.txt`：slot discipline 修正 titleActions 行 + 标注槽位所属家族
- `company-ui-skills/llms-full.txt` / `llms-full-cn.txt`：StatisticsListPage props 表加"新增放右"语义
- `xdy-prototype-to-smartlist` skill：toolbar 布局章节补跨模板差异表（防把 SmartListTemplate 的 API 套到 StatisticsListPage）

## 教训（通用模式）

- **规范性内容必须给"确定性默认值"**，"两个都行"等于让 AI 掷硬币
- **AI 最先读到的位置**（skill 头部 / llms.txt）放最高频的确定性答案，中段的详细规范是补充不是答案
- 多个文档源（skill / llms.txt / llms-full.txt）描述同一件事时必须同步，冲突时 AI 行为不可预测
- 用模板组件写页面时，**先查官方 demo 对应章节原样抄插槽用法**（skill 第八条红线），不要从 props 名反推位置
