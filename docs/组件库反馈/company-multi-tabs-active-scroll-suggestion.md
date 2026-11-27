# 组件库改进建议：CompanyMultiTabs 激活页签自动滚入可视区

> 来源：yph-react 项目实战反馈（2026-11-20）
> 涉及组件：`CompanyMultiTabs`（template-components/CompanyMultiTabs）
> 优先级建议：高（所有页签溢出场景必现，业务侧无法优雅绕过）

---

## 一、问题描述

`CompanyMultiTabs` 的页签列表容器为 `overflow-x: auto`（滚动条隐藏，依赖滚轮/拖拽滚动）。当页签数量超出容器宽度后：

- **点击侧边栏菜单打开新页面** → 新页签追加到列表最右侧，处于滚动裁剪区外，**用户看不到刚打开的页签**
- 点击侧边栏打开一个「早已打开但在滚动区外」的页签 → 该页签被激活，但仍不可见
- 关闭中间某个页签后自动切到相邻页签 → 相邻页签可能同样不可见

根因：组件内部**没有任何「激活页签滚入可视区」的逻辑**。全库检索 `scrollIntoView`，`CompanySidebar` 的 `FirstSidebar`/`SecondSidebar` 都有对应处理（一级栏 hover 预切换、二级栏 `.menu-item.active` 滚动定位），唯独 `CompanyMultiTabs` 缺失，属于组件族内行为不一致。

## 二、业务侧临时方案（当前 yph-react 的 workaround）

业务方在 `TabBar.tsx` 用 useEffect 联动，暴露出三个问题：

```tsx
useEffect(() => {
  const list = document.querySelector<HTMLElement>('.company-multi-tabs__list')
  if (!list) return
  const activeEl = list.querySelector<HTMLElement>('.company-multi-tabs__item.is-active')
  if (!activeEl) return
  const itemLeft = activeEl.offsetLeft
  const itemRight = itemLeft + activeEl.offsetWidth
  if (itemLeft < list.scrollLeft || itemRight > list.scrollLeft + list.clientWidth) {
    list.scrollTo({ left: itemLeft - 12, behavior: 'smooth' })
  }
}, [activeTabKey, tabs])
```

1. **依赖内部 DOM class**（`.company-multi-tabs__list` / `.company-multi-tabs__item.is-active`）——属于未承诺的实现细节，组件库重构 class 命名即静默失效（querySelector 返回 null，无任何报错）
2. **时序脆弱**：页签增删 → React 渲染 → effect 中查询 DOM，若组件内部有异步渲染/动画，可能取到旧布局（offsetLeft 不准）
3. **每个使用方都要抄一遍**——AdminLayoutTemplate 的用户默认拿到的是「有缺陷」的页签行为

## 三、建议方案

### 方案 A（推荐）：组件内置激活页签自动滚动

在 `CompanyMultiTabs` 内部，监听 `activeKey` 与 `items` 变化，把激活页签滚入可视区。与 `SecondSidebar` 已有的 `.menu-item.active` scrollIntoView 模式保持一致：

```tsx
// CompanyMultiTabs/index.js（示意）
const listRef = useRef(null);

useEffect(() => {
  const list = listRef.current;
  if (!list) return;
  const activeEl = list.querySelector('[data-active="true"]');
  // 或 activeEl = itemsMap.get(activeKey)?.el
  if (!activeEl) return;
  const left = activeEl.offsetLeft;
  const right = left + activeEl.offsetWidth;
  if (left < list.scrollLeft || right > list.scrollLeft + list.clientWidth) {
    list.scrollTo({ left: left - 12, behavior: 'smooth' });
  }
}, [activeKey, items]);
```

实现要点：

| 要点 | 说明 |
|------|------|
| 用 ref 而非 document.querySelector | 组件实例内定位，避免多实例/嵌套场景互相命中 |
| 给页签元素加 `data-active` 或直接持有激活项 DOM ref | 不依赖面向用户的 class 命名 |
| 仅在溢出时滚动（判断条件保留） | 页签未溢出时不产生多余滚动 |
| `behavior: 'smooth'` + 预留 12px 边距 | 与侧边栏滚动定位手感一致 |
| RAF/双重 effect 处理首次挂载 | 新页签刚插入 DOM 后立即量 offsetLeft 可能是插入前布局，必要时 `requestAnimationFrame` 包一层 |

### 方案 B：暴露受控滚动 API（补充选项)

若担心内置行为影响存量用户（如有人依赖「不自动滚动」），可向后兼容地两者兼有：

- 默认内置自动滚动（方案 A）
- 提供 prop 关闭 + 高级控制：

```ts
interface CompanyMultiTabsProps {
  /** 激活页签变化时自动滚入可视区，默认 true */
  autoScrollToActive?: boolean;
  /** ref 方法：手动滚动到指定页签 */
  scrollToTab?: (key: string, options?: ScrollIntoViewOptions) => void;
}
```

`scrollToTab` 还能覆盖「业务方主动定位」场景（如从搜索面板跳转某页签）。

### 方案 C：CSS 锚定定位（最简，但行为不可控）

页签元素加 `scroll-margin-left: 12px`，激活项用 `element.scrollIntoView({ block: 'nearest', inline: 'nearest' })`。代码量最小，但 `inline: 'nearest'` 在部分浏览器的水平滚动行为不完全一致，且无法精确控制边距手感——仅作为 A 的简化备选。

## 四、验收清单

- [ ] 页签溢出时：点侧边栏菜单开新页 → 新页签自动滚入可视区（平滑动画）
- [ ] 页签溢出时：点击「更多」打开远端已有页签 → 该页签滚入可视区
- [ ] 关闭当前页签自动切相邻页签 → 相邻页签滚入可视区
- [ ] 页签未溢出：任何操作不产生滚动
- [ ] 多实例共存（如嵌套 Demo）互不干扰
- [ ] 首次挂载即激活远端页签（如刷新后恢复路由对应页签）也能正确定位
- [ ] `AdminLayoutTemplate` 集成路径下行为一致

## 五、相关背景（组件族一致性）

- `SecondSidebar.js` 已有：`menuListRef.current.querySelector('.menu-item.active').scrollIntoView({ block: 'nearest' })`（含 display:none no-op 注释）
- `FirstSidebar.js` 已有：hover 预切换时的 scrollIntoView
- 建议顺手在文档（`docs/template-components/company-multi-tabs.md`）补一节「自动滚动行为说明」，并在 SKILL.md 版本历史中记录该行为变更（默认开启时属于行为增强，需 bump minor）

---

*建议人：yph-react 前端（壹品慧中台）*
*复现环境：@donglegeyu/company-ui@2.14.0，React 19.2，Vite 8*
